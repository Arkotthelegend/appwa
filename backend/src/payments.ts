import { createHash, randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException, ForbiddenException, HttpException, Inject, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { Prisma, type PaymentStatus } from '@prisma/client';
import type { z } from 'zod';
import { safeImage, type UploadedImage } from './assets';
import { codesFor, requireCode } from './auth';
import { ENV, type Environment } from './config';
import { Database } from './database';
import { activeGrant } from './entitlements';
import { LearningClock } from './learning-clock';
import { createLearnerNotification } from './notifications';
import { permissions as p } from './permissions';
import * as input from './payment-contracts';
import { paymentSales } from './payment-sales';
import { checkEvidence, EvidenceStore } from './payment-evidence';
import { OfflineCursors } from './offline-cursors';

const day = 86_400_000;
const pageSize = 20;
const quoteScope = 'android-kpay-quote';
const recipientSelect = { id: true, displayName: true, transferIdentifier: true } as const;
const productImage = { image: { select: { productId: true } } } as const;
const productOrder: Prisma.PremiumProductOrderByWithRelationInput[] = [
  { sortOrder: 'asc' },
  { durationDays: { sort: 'asc', nulls: 'last' } },
  { priceMmk: 'asc' },
  { sku: 'asc' },
];
function productWithImage<T extends { image: { productId: string } | null }>({ image, ...product }: T) {
  return { ...product, hasImage: image !== null };
}
const ownerView = {
  id: true, productId: true, productSnapshot: true, amountExpectedMmk: true, amountClaimedMmk: true,
  claimedReference: true, paymentMethod: true, source: true, paymentDate: true, status: true, customerFeedback: true,
  createdAt: true, submittedAt: true, updatedAt: true,
  recipient: { select: { id: true, displayName: true, transferIdentifier: true, maskedIdentifier: true } },
  evidence: { where: { state: 'READY' }, select: { id: true, createdAt: true }, orderBy: { createdAt: 'desc' } },
} satisfies Prisma.PaymentSubmissionSelect;

const referenceView = {
  id: true, paymentMethod: true, productSnapshot: true, claimedReference: true, status: true, customerFeedback: true,
  submittedAt: true,
} satisfies Prisma.PaymentSubmissionSelect;

function referenceSummary(row: Prisma.PaymentSubmissionGetPayload<{ select: typeof referenceView }>) {
  const { productSnapshot, claimedReference, ...details } = row;
  return { ...details, productName: input.snapshot.parse(productSnapshot).name, referenceEnding: claimedReference?.slice(-4) };
}
const adminView = {
  ...ownerView, recipient: { select: { id: true, displayName: true, maskedIdentifier: true } },
  userId: true, assignedReviewerId: true, verifiedReference: true, verificationAt: true, reviewedAt: true,
  senderName: true, senderPhoneLast4: true, notes: true,
  user: { select: { displayName: true, email: true } },
  reviewer: { select: { displayName: true, email: true } },
} satisfies Prisma.PaymentSubmissionSelect;

const page = <T>(rows: T[], offset: number) => ({
  items: rows.slice(0, pageSize), next: rows.length > pageSize ? offset + pageSize : null,
});

export async function paymentAudit(tx: Prisma.TransactionClient, actorId: string, action: string, entityId: string,
  requestId: string, metadata?: Prisma.InputJsonObject) {
  await tx.paymentAuditLog.create({ data: { actorId, action, entityId, requestId, metadata } });
}

type Action = 'assign' | 'request-info' | 'hold' | 'reject' | 'approve';
type ActionInput = z.infer<typeof input.assignment | typeof input.decision | typeof input.hold | typeof input.approval>;
type ReviewDetails = Partial<Pick<Prisma.PaymentReviewEventUncheckedCreateInput,
  'notes' | 'verifiedAmountMmk' | 'verificationConfirmed' | 'metadata'>>;

@Injectable()
export class Payments {
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(EvidenceStore) private readonly store: EvidenceStore,
    @Inject(LearningClock) private readonly clock: LearningClock,
    @Inject(ENV) private readonly env: Environment,
    @Inject(OfflineCursors) private readonly cursors: OfflineCursors,
  ) {}

  async products(activeOnly = true) {
    const rows = await this.db.premiumProduct.findMany({
      where: activeOnly ? { isActive: true } : {}, orderBy: productOrder, take: 250, include: productImage,
    });
    return rows.map(productWithImage);
  }

  async product(id: string) {
    const row = await this.db.premiumProduct.findFirst({ where: { id, isActive: true }, include: productImage });
    if (!row) throw new NotFoundException('Package unavailable');
    return productWithImage(row);
  }

  async packageImage(id: string, activeOnly = true) {
    const row = await this.db.premiumProductImage.findFirst({
      where: { productId: id, ...(activeOnly && { product: { isActive: true } }) },
      select: { bytes: true },
    });
    if (!row) throw new NotFoundException('Package image unavailable');
    return Buffer.from(row.bytes);
  }

  async saveProduct(actor: string, { removeImage, ...data }: z.infer<typeof input.product>,
    id?: string, version?: number, file?: UploadedImage) {
    if (file && removeImage) throw new BadRequestException('Choose whether to replace or remove the image');
    const bytes = file ? new Uint8Array(await safeImage(file, { size: 960 })) : undefined;
    return this.db.serializable(async (tx) => {
      requireCode(await codesFor(tx, actor), p.productManage);
      if (data.scope === 'SUBJECT' && !await tx.subject.findUnique({ where: { id: data.scopeKey! }, select: { id: true } })) {
        throw new BadRequestException('Choose an existing subject');
      }
      if (id && !(await tx.premiumProduct.updateMany({ where: { id, version }, data: { ...data, version: { increment: 1 } } })).count) {
        throw new ConflictException('Package changed. Reload before editing.');
      }
      const product = id ? await tx.premiumProduct.findUniqueOrThrow({ where: { id } }) : await tx.premiumProduct.create({ data });
      if (bytes) {
        await tx.premiumProductImage.upsert({
          where: { productId: product.id }, create: { productId: product.id, bytes }, update: { bytes },
        });
      }
      if (removeImage) await tx.premiumProductImage.deleteMany({ where: { productId: product.id } });
      const hasImage = await tx.premiumProductImage.count({ where: { productId: product.id } }) > 0;
      await paymentAudit(tx, actor, id ? 'product.update' : 'product.create', product.id, randomUUID(), {
        sku: product.sku, priceMmk: product.priceMmk, scope: product.scope, scopeKey: product.scopeKey,
        durationDays: product.durationDays, sortOrder: product.sortOrder, isActive: product.isActive, version: product.version, hasImage,
      });
      return { ...product, hasImage };
    });
  }

  async reorderProducts(actor: string, orderedIds: string[]) {
    return this.db.serializable(async (tx) => {
      requireCode(await codesFor(tx, actor), p.productManage);
      const existing = await tx.premiumProduct.findMany({
        where: { id: { in: orderedIds } },
        select: { id: true },
      });
      if (existing.length !== orderedIds.length) {
        throw new BadRequestException('Choose existing packages to reorder');
      }
      for (const [index, productId] of orderedIds.entries()) {
        await tx.premiumProduct.update({
          where: { id: productId },
          data: { sortOrder: (index + 1) * 10, version: { increment: 1 } },
        });
      }
      await paymentAudit(tx, actor, 'product.reorder', orderedIds[0]!, randomUUID(), { orderedIds });
      const rows = await tx.premiumProduct.findMany({ orderBy: productOrder, take: 250, include: productImage });
      return rows.map(productWithImage);
    });
  }

  recipients() {
    return this.db.paymentRecipientAccount.findMany({ orderBy: { updatedAt: 'desc' }, take: 100, select: {
      id: true, provider: true, displayName: true, maskedIdentifier: true, isActive: true,
    } });
  }

  saveRecipient(actor: string, data: z.infer<typeof input.recipient>) {
    return this.db.serializable(async (tx) => {
      requireCode(await codesFor(tx, actor), p.productManage);
      const action = 'recipient.configure';
      const prior = await tx.paymentAuditLog.findFirst({ where: { actorId: actor, action, requestId: data.requestId } });
      if (prior) return tx.paymentRecipientAccount.findUniqueOrThrow({ where: { id: prior.entityId } });
      const fields = { displayName: data.displayName, updatedBy: actor, isActive: data.isActive };
      const row = await tx.paymentRecipientAccount.upsert({
        where: { provider_transferIdentifier: { provider: data.provider, transferIdentifier: data.transferIdentifier } },
        update: fields, create: { ...fields, provider: data.provider, transferIdentifier: data.transferIdentifier,
          maskedIdentifier: '••••' + data.transferIdentifier.slice(-4) },
      });
      if (data.isActive) await tx.paymentRecipientAccount.updateMany({ where: { provider: data.provider, id: { not: row.id }, isActive: true }, data: { isActive: false, updatedBy: actor } });
      await paymentAudit(tx, actor, action, row.id, data.requestId, { isActive: data.isActive });
      return row;
    }, true);
  }

  updateRecipient(actor: string, recipientId: string, data: z.infer<typeof input.recipientUpdate>) {
    return this.db.serializable(async (tx) => {
      requireCode(await codesFor(tx, actor), p.productManage);
      const action = 'recipient.update';
      const select = { id: true, provider: true, displayName: true, maskedIdentifier: true, isActive: true } as const;
      const prior = await tx.paymentAuditLog.findUnique({
        where: { actorId_action_entityId_requestId: { actorId: actor, action, entityId: recipientId, requestId: data.requestId } },
      });
      if (prior) return tx.paymentRecipientAccount.findUniqueOrThrow({ where: { id: recipientId }, select });
      const existing = await tx.paymentRecipientAccount.findUnique({ where: { id: recipientId }, select });
      if (!existing) throw new NotFoundException('Recipient not found');
      const updated = await tx.paymentRecipientAccount.update({
        where: { id: recipientId },
        data: { isActive: data.isActive, ...(data.displayName ? { displayName: data.displayName } : {}), updatedBy: actor },
        select,
      });
      if (data.isActive) {
        await tx.paymentRecipientAccount.updateMany({
          where: { provider: updated.provider, id: { not: updated.id }, isActive: true },
          data: { isActive: false, updatedBy: actor },
        });
      }
      await paymentAudit(tx, actor, action, updated.id, data.requestId, { isActive: updated.isActive, provider: updated.provider });
      return updated;
    }, true);
  }

  start(userId: string, data: z.infer<typeof input.draft>) {
    return this.createSubmission(userId, data);
  }

  async referenceOptions(userId: string) {
    const [products, recipient, waveRecipient, now] = await Promise.all([
      this.db.premiumProduct.findMany({
        where: { isActive: true, scope: 'ALL' }, orderBy: productOrder, take: 250, include: productImage,
      }),
      this.db.paymentRecipientAccount.findFirst({
        where: { isActive: true, provider: 'KPay' }, orderBy: { updatedAt: 'desc' }, select: recipientSelect,
      }),
      this.db.paymentRecipientAccount.findFirst({
        where: { isActive: true, provider: 'Wave' }, orderBy: { updatedAt: 'desc' }, select: recipientSelect,
      }),
      this.clock.now(this.db),
    ]);
    const owned = new Set(products.length ? (await this.db.userEntitlement.findMany({
      where: { ...activeGrant(now), userId, productId: { in: products.map(({ id }) => id) } },
      select: { productId: true },
    })).map(({ productId }) => productId) : []);
    return { recipient, waveRecipient, products: await Promise.all(products.map(async (product) => {
      const { id, version, sortOrder, name, priceMmk, durationDays, descriptionMm, descriptionEn, image } = product;
      const alreadyPurchased = owned.has(id);
      const sign = (account: typeof recipient) => account && !alreadyPurchased ? this.cursors.sign({ owner: userId, scope: quoteScope,
        value: JSON.stringify({ productId: id, version, recipientId: account.id, snapshot: packageSnapshot(product) }),
        expiresAt: now.getTime() + day,
      }) : null;
      return { id, version, sortOrder, name, priceMmk, durationDays, descriptionMm, descriptionEn, hasImage: image !== null, alreadyPurchased,
        quote: await sign(recipient), waveQuote: await sign(waveRecipient) };
    })) };
  }

  async submitReference(userId: string, data: z.infer<typeof input.androidReference>) {
    return referenceSummary(await this.createSubmission(userId, data, data.claimedReference, data.quote));
  }

  private createSubmission(userId: string, data: z.infer<typeof input.draft>, claimedReference?: string, token?: string) {
    const source = claimedReference ? 'ANDROID_REFERENCE' : 'SCREENSHOT';
    return this.db.serializable(async (tx) => {
      const prior = await tx.paymentSubmission.findUnique({
        where: { userId_requestId: { userId, requestId: data.requestId } }, select: ownerView,
      });
      if (prior) {
        if (prior.productId !== data.productId || prior.source !== source ||
            (claimedReference && prior.claimedReference !== claimedReference)) {
          throw new ConflictException('Use a new request identifier for a different submission');
        }
        return prior;
      }
      const now = await this.clock.now(tx);
      if (await tx.paymentSubmission.count({ where: { userId, createdAt: { gte: new Date(now.getTime() - day) } } }) >= 12) {
        throw new HttpException('Daily payment request limit reached', 429);
      }
      const terms = token ? await this.quotedTerms(userId, data, token, now) : await this.currentTerms(tx, data, source);
      if (!terms || (!claimedReference && (!this.env.SUPABASE_STORAGE_URL || !this.env.SUPABASE_STORAGE_KEY))) {
        throw new ServiceUnavailableException('Payment submissions are temporarily unavailable');
      }
      if (claimedReference &&
        await tx.userEntitlement.findFirst({
          where: { ...activeGrant(now), userId, productId: data.productId }, select: { id: true },
        })) {
        throw new ConflictException({ code: 'PLAN_ALREADY_PURCHASED', message: 'You already purchased this plan.' });
      }
      const { provider } = await tx.paymentRecipientAccount.findUniqueOrThrow({
        where: { id: terms.recipientId }, select: { provider: true },
      });
      const row = await tx.paymentSubmission.create({
        data: { userId, requestId: data.requestId, recipientId: terms.recipientId, paymentMethod: provider, productId: data.productId,
          amountExpectedMmk: terms.snapshot.priceMmk, productSnapshot: terms.snapshot, source,
          ...(claimedReference && { claimedReference, status: 'SUBMITTED', submittedAt: now }) },
        select: ownerView,
      });
      if (claimedReference) await this.event(tx, userId, row.id, data.requestId, 'DRAFT', 'SUBMITTED', 'submit');
      return row;
    }, true);
  }

  private async currentTerms(tx: Prisma.TransactionClient, data: z.infer<typeof input.draft>, source: string) {
    if (source === 'ANDROID_REFERENCE' && this.env.MEMBERSHIP_POLICY_ENABLED) {
      throw new ConflictException('Open the latest Reed app to get updated payment instructions');
    }
    const product = await tx.premiumProduct.findFirst({ where: { id: data.productId, isActive: true } });
    if (!product) throw new NotFoundException('Package unavailable');
    if (product.version !== data.version) throw new ConflictException('Package changed. Refresh the package list before transferring.');
    const recipient = await tx.paymentRecipientAccount.findFirst({ where: { isActive: true, provider: 'KPay' }, orderBy: { updatedAt: 'desc' }, select: { id: true } });
    return recipient && { recipientId: recipient.id, snapshot: packageSnapshot(product) };
  }

  private async quotedTerms(userId: string, data: z.infer<typeof input.draft>, token: string, now: Date) {
    const quote = await this.cursors.verify(token, userId, quoteScope).catch(() => null);
    if (quote?.expiresAt && quote.expiresAt > now.getTime()) {
      const terms = input.paymentQuote.safeParse(JSON.parse(quote.value));
      if (terms.success && terms.data.productId === data.productId && terms.data.version === data.version) return terms.data;
    }
    throw new ConflictException({ code: 'PAYMENT_QUOTE_EXPIRED', message: 'Payment instructions changed. Refresh the package details.' });
  }

  async mine(userId: string, offset: number) {
    return page(await this.db.paymentSubmission.findMany({ where: { userId, source: 'SCREENSHOT' }, select: ownerView,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: offset, take: pageSize + 1 }), offset);
  }

  async references(userId: string, offset: number) {
    const rows = await this.db.paymentSubmission.findMany({ where: { userId, source: 'ANDROID_REFERENCE' }, select: referenceView,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: offset, take: pageSize + 1 });
    const result = page(rows, offset);
    return { ...result, items: result.items.map(referenceSummary) };
  }

  notices(userId: string) {
    return this.db.paymentNotice.findMany({ where: { userId, seenAt: null }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], take: 20,
      select: { id: true, submissionId: true, status: true, feedback: true } });
  }

  async noticeSeen(userId: string, id: string) {
    await this.db.paymentNotice.updateMany({ where: { id, userId, seenAt: null }, data: { seenAt: new Date() } });
    return { seen: true };
  }

  async owned(userId: string, id: string, tx: Prisma.TransactionClient = this.db) {
    const row = await tx.paymentSubmission.findFirst({ where: { id, userId }, select: ownerView });
    if (!row) throw new NotFoundException('Payment request not found');
    return row;
  }

  async upload(userId: string, id: string, data: z.infer<typeof input.upload | typeof input.amend>, file: UploadedImage | undefined) {
    await this.owned(userId, id);
    const screenshot = await checkEvidence(file, this.env.PAYMENT_EVIDENCE_MAX_BYTES);
    const expected = 'amountClaimedMmk' in data ? 'DRAFT' : 'MORE_INFO_REQUIRED';
    const prepared = await this.db.serializable(async (tx) => {
      const row = await this.owned(userId, id, tx);
      const prior = await tx.paymentEvidence.findUnique({ where: { submissionId_uploadId: { submissionId: id, uploadId: data.requestId } } });
      if (prior) {
        if (prior.hash !== screenshot.hash) throw new ConflictException('Use a new request when choosing a different screenshot');
        if (prior.state === 'READY') return { row };
        if (prior.state !== 'UPLOADING') throw new ConflictException('Start a new upload');
      }
      if (row.status !== expected) throw new ConflictException('This request cannot accept evidence now');
      if (prior) return { prior };
      if (await tx.paymentEvidence.count({ where: { submission: { userId }, createdAt: { gte: new Date(Date.now() - day) } } }) >= 16) {
        throw new HttpException('Daily screenshot limit reached', 429);
      }
      return { prior: await tx.paymentEvidence.create({ data: {
        submissionId: id, uploadId: data.requestId, hash: screenshot.hash, path: id + '/' + randomUUID() + '.webp',
      } }) };
    }, true);
    if (prepared.row) return prepared.row;
    const evidence = prepared.prior!;
    await this.store.put(evidence.path, screenshot.bytes);
    return this.db.serializable(async (tx) => {
      const row = await this.owned(userId, id, tx);
      const revision = await tx.paymentEvidence.findUniqueOrThrow({ where: { id: evidence.id } });
      if (revision.state === 'READY') return row;
      if (row.status !== expected || revision.state !== 'UPLOADING') throw new ConflictException('This payment request changed');
      const now = await this.clock.now(tx);
      const next = expected === 'DRAFT' ? 'SUBMITTED' : 'UNDER_REVIEW';
      await tx.paymentEvidence.update({ where: { id: revision.id }, data: { state: 'READY' } });
      await tx.paymentSubmission.update({ where: { id }, data: { status: next, customerFeedback: null,
        ...('amountClaimedMmk' in data && {
          amountClaimedMmk: data.amountClaimedMmk, claimedReference: data.claimedReference, paymentDate: data.paymentDate,
          senderName: data.senderName, senderPhoneLast4: data.senderPhoneLast4, notes: data.notes, submittedAt: now,
        }) } });
      await this.event(tx, userId, id, data.requestId, row.status, next, next === 'SUBMITTED' ? 'submit' : 'amend', {
        metadata: { evidenceId: evidence.id, ...(next === 'UNDER_REVIEW' ? { customerNote: data.notes ?? '' } : {}) },
      });
      return this.owned(userId, id, tx);
    }, true);
  }

  cancel(userId: string, id: string, requestId: string) {
    return this.db.serializable(async (tx) => {
      const row = await this.owned(userId, id, tx);
      if (row.status === 'CANCELLED') return row;
      if (row.status !== 'DRAFT' && row.status !== 'SUBMITTED') throw new ConflictException('This request cannot be cancelled now');
      await tx.paymentSubmission.update({ where: { id }, data: { status: 'CANCELLED' } });
      await this.event(tx, userId, id, requestId, row.status, 'CANCELLED', 'cancel');
      return this.owned(userId, id, tx);
    });
  }

  async queue(actor: string, query: z.infer<typeof input.queue>) {
    const codes = await codesFor(this.db, actor);
    const visible = this.visibility(actor, codes);
    const { status, source, productId, userId, reviewerId, reference, amount, q, paymentFrom, paymentTo, submittedFrom, submittedTo, offset } = query;
    const where: Prisma.PaymentSubmissionWhereInput = {
      AND: [visible, { status, source, productId, userId, assignedReviewerId: reviewerId, amountClaimedMmk: amount,
        ...((paymentFrom || paymentTo) && { paymentDate: { gte: paymentFrom, lte: paymentTo } }),
        ...((submittedFrom || submittedTo) && { submittedAt: { gte: submittedFrom, lte: submittedTo } }),
        ...(reference && { OR: [{ claimedReference: reference }, { verifiedReference: reference }] }),
      }, ...(q ? [{ OR: [
        { claimedReference: { contains: q, mode: 'insensitive' as const } },
        { verifiedReference: { contains: q, mode: 'insensitive' as const } },
        { product: { name: { contains: q, mode: 'insensitive' as const } } },
        ...(input.cancellation.shape.requestId.safeParse(q).success ? [{ id: q }, { userId: q }] : []),
      ] }] : [])],
    };
    const [rows, counts] = await Promise.all([
      this.db.paymentSubmission.findMany({ where, select: adminView, orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
        skip: offset, take: pageSize + 1 }),
      this.db.paymentSubmission.groupBy({ by: ['status'], where: visible, _count: { _all: true } }),
    ]);
    return { ...page(rows, offset), counts: Object.fromEntries(counts.map((r) => [r.status, r._count._all])) };
  }

  sales(query: z.infer<typeof input.salesQuery>) {
    return paymentSales(this.db, query);
  }

  async detail(actor: string, id: string) {
    return this.adminPayment(this.db, actor, id, await codesFor(this.db, actor));
  }

  async history(actor: string, id: string, offset: number) {
    await this.detail(actor, id);
    return page(await this.db.paymentReviewEvent.findMany({ where: { submissionId: id },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: offset, take: pageSize + 1 }), offset);
  }

  async evidence(actor: string, id: string, evidenceId: string, admin: boolean) {
    if (admin) {
      const codes = await codesFor(this.db, actor);
      requireCode(codes, p.paymentReview);
      const payment = await this.adminPayment(this.db, actor, id, codes);
      if (payment.assignedReviewerId !== actor && !codes.includes(p.manageAdmin)) {
        throw new ForbiddenException('Claim the submission before opening evidence');
      }
    } else await this.owned(actor, id);
    const evidence = await this.db.paymentEvidence.findFirst({ where: { id: evidenceId, submissionId: id, state: 'READY' } });
    if (!evidence) throw new NotFoundException('Screenshot unavailable');
    if (admin) await paymentAudit(this.db, actor, 'evidence.view', evidence.id, randomUUID(), { submissionId: id });
    return this.store.get(evidence.path);
  }

  async audit(offset: number) {
    return page(await this.db.paymentAuditLog.findMany({ orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: offset, take: pageSize + 1 }), offset);
  }

  async purge(actor: string, only?: string) {
    const codes = await codesFor(this.db, actor);
    requireCode(codes, p.manageAdmin);
    requireCode(codes, p.paymentAudit);
    const cutoff = new Date(Date.now() - this.env.PAYMENT_EVIDENCE_RETENTION_DAYS * day);
    const oldUpload = { state: 'UPLOADING', createdAt: { lt: new Date(Date.now() - 3600_000) } };
    const eligible: Prisma.PaymentEvidenceWhereInput = only ? { id: only, OR: [
      { state: { in: ['DELETING', 'READY'] } }, oldUpload,
    ] } : { OR: [
      { state: 'DELETING' },
      oldUpload,
      { state: 'READY', createdAt: { lt: cutoff }, submission: { status: { in: ['APPROVED', 'REJECTED', 'CANCELLED'] } } },
    ] };
    const rows = await this.db.paymentEvidence.findMany({ where: eligible, orderBy: { createdAt: 'asc' }, take: 50 });
    let deleted = 0;
    for (const row of rows) {
      // Revoking API visibility commits before deleting the remote object. A failed deletion remains retryable.
      const claimed = await this.db.paymentEvidence.updateMany({ where: { AND: [eligible, { id: row.id }] }, data: { state: 'DELETING' } });
      if (!claimed.count) continue;
      await this.store.remove(row.path);
      await this.db.$transaction(async (tx) => {
        if ((await tx.paymentEvidence.updateMany({ where: { id: row.id, state: 'DELETING' }, data: {
          state: 'DELETED', deletedAt: new Date(), hash: '',
        } })).count) {
          await paymentAudit(tx, actor, 'evidence.delete', row.id, randomUUID(), { submissionId: row.submissionId });
        }
      });
      deleted++;
    }
    return { deleted };
  }

  async action(actor: string, id: string, action: Action, data: ActionInput) {
    try {
      return await this.db.serializable(async (tx) => {
        const codes = await codesFor(tx, actor);
        requireCode(codes, { assign: p.paymentAssign, 'request-info': p.paymentReview, hold: p.paymentReview,
          reject: p.paymentReject, approve: p.paymentApprove }[action]);
        await tx.$queryRaw`SELECT id FROM "PaymentSubmission" WHERE id = ${id}::uuid FOR UPDATE`;
        // A retry by the same actor can return the committed result after reassignment.
        const retry = await tx.paymentReviewEvent.findUnique({ where: {
          submissionId_actorId_requestId: { submissionId: id, actorId: actor, requestId: data.requestId },
        } });
        if (retry) {
          if (retry.decision !== action) throw new ConflictException('Use a new request identifier for a different action');
          return { id, status: retry.newStatus };
        }
        const row = await this.adminPayment(tx, actor, id, codes);
        if (action === 'approve' && row.status === 'APPROVED') return { id, status: row.status };
        const now = await this.clock.now(tx);
        let status: PaymentStatus;
        let changes: Prisma.PaymentSubmissionUncheckedUpdateInput;
        let details: ReviewDetails = {};
        if (action === 'assign') {
          if (!['SUBMITTED', 'UNDER_REVIEW', 'MORE_INFO_REQUIRED', 'ON_HOLD'].includes(row.status)) throw new ConflictException('This request is closed');
          const reviewer = ('reviewerId' in data && data.reviewerId) || actor;
          if (reviewer !== actor) requireCode(codes, p.manageAdmin);
          if (reviewer === row.userId) throw new ForbiddenException('A reviewer cannot review their own payment');
          requireCode(await codesFor(tx, reviewer), p.paymentReview);
          status = row.status === 'SUBMITTED' ? 'UNDER_REVIEW' : row.status;
          changes = { assignedReviewerId: reviewer };
          details = { metadata: { reviewerId: reviewer } };
        } else {
          if (row.assignedReviewerId !== actor || actor === row.userId) throw new ForbiddenException('Claim this payment before reviewing it');
          if (row.status !== 'UNDER_REVIEW' && !(row.status === 'ON_HOLD' && (action === 'approve' || action === 'reject'))) {
            throw new ConflictException('Payment must be under review');
          }
          if (action === 'approve' && 'checklist' in data) {
            if (data.verifiedAmountMmk !== row.amountExpectedMmk) {
              throw new BadRequestException('Verified funds must equal the original price');
            }
            if (row.source === 'ANDROID_REFERENCE') {
              if (!data.verifiedReference || data.verifiedReference !== row.claimedReference) {
                throw new BadRequestException('The verified transfer reference must match the submitted reference');
              }
            } else if (!row.evidence.length) {
              throw new BadRequestException('Screenshot evidence must be available');
            }
            const receivedAt = new Date(Math.floor(data.receivedAt.getTime() / 1000) * 1000);
            const fingerprint = createHash('sha256').update(data.verifiedAmountMmk + ':' + receivedAt.toISOString()).digest('hex');
            const reused = await tx.paymentSubmission.findFirst({ where: { recipientId: row.recipient.id, OR: [
              { receiptFingerprint: fingerprint }, ...(data.verifiedReference ? [{ verifiedReference: data.verifiedReference }] : []),
            ] }, select: { id: true } });
            if (reused) throw this.duplicate();
            await this.grant(tx, row, actor, now);
            status = 'APPROVED';
            changes = { verifiedReference: data.verifiedReference ?? null, receiptFingerprint: fingerprint, reviewedAt: now, verificationAt: now,
              ...(row.source === 'ANDROID_REFERENCE' && { customerFeedback: null }) };
            details = { notes: data.notes, verifiedAmountMmk: data.verifiedAmountMmk, verificationConfirmed: true, metadata: {
              checklist: data.checklist, verifiedReference: data.verifiedReference ?? null, receivedAt: receivedAt.toISOString(),
              referenceUnavailableReviewed: data.referenceUnavailableReviewed ?? false,
            } };
          } else if (action === 'hold') {
            if (row.source !== 'ANDROID_REFERENCE') throw new ConflictException('Only Android references can be put on hold');
            const feedback = 'feedback' in data ? data.feedback : undefined;
            status = 'ON_HOLD';
            changes = { customerFeedback: feedback ?? null };
            details = { notes: 'notes' in data ? data.notes : undefined, metadata: { customerFeedback: feedback ?? null } };
          } else if ('feedback' in data) {
            if (action === 'request-info' && row.source === 'ANDROID_REFERENCE') {
              throw new ConflictException('Reject with feedback if the learner needs to submit a corrected reference');
            }
            status = action === 'reject' ? 'REJECTED' : 'MORE_INFO_REQUIRED';
            changes = { customerFeedback: data.feedback, ...(status === 'REJECTED' && { reviewedAt: now }) };
            details = { notes: data.notes, metadata: { customerFeedback: data.feedback } };
          } else throw new BadRequestException('Missing review details');
        }
        await tx.paymentSubmission.update({ where: { id }, data: { ...changes, status } });
        const event = await this.event(tx, actor, id, data.requestId, row.status, status, action, details);
        if (row.source === 'ANDROID_REFERENCE' && action !== 'assign') {
          await tx.paymentNotice.updateMany({ where: { submissionId: id, seenAt: null }, data: { seenAt: now } });
          const feedback = typeof changes.customerFeedback === 'string' ? changes.customerFeedback.trim() : '';
          if (status === 'ON_HOLD' || (status === 'APPROVED' && input.snapshot.parse(row.productSnapshot).scope === 'ALL')) {
            await tx.paymentNotice.create({ data: { id: event.id, userId: row.userId, submissionId: id, status,
              feedback: feedback || null } });
          }
          if (status === 'APPROVED' || status === 'REJECTED' || status === 'ON_HOLD' || status === 'MORE_INFO_REQUIRED') {
            const titleEn = status === 'APPROVED'
              ? 'Payment approved'
              : status === 'REJECTED'
                ? 'Payment rejected'
                : status === 'ON_HOLD'
                  ? 'Payment on hold'
                  : 'More information needed for payment';
            const titleMy = status === 'APPROVED'
              ? 'ငွေပေးချေမှု အတည်ပြုပြီးပါပြီ'
              : status === 'REJECTED'
                ? 'ငွေပေးချေမှု ပယ်ချထားပါသည်'
                : status === 'ON_HOLD'
                  ? 'ငွေပေးချေမှုကို ခေတ္တဆိုင်းငံ့ထားပါသည်'
                  : 'ငွေပေးချေမှုအတွက် အချက်အလက် ထပ်မံလိုအပ်ပါသည်';
            const fallbackEn = status === 'APPROVED'
              ? 'Your Premium access is now active.'
              : status === 'REJECTED'
                ? 'Please review your payment details and submit again.'
                : 'Please check your payment status in Subscriptions.';
            const fallbackMy = status === 'APPROVED'
              ? 'သင့် Premium အသုံးပြုခွင့်ကို ဖွင့်ပေးပြီးပါပြီ။'
              : status === 'REJECTED'
                ? 'ငွေပေးချေမှု အချက်အလက်များကို ပြန်စစ်ပြီး ထပ်မံတင်ပြပါ။'
                : 'စာရင်းသွင်းမှုများ စာမျက်နှာတွင် ငွေပေးချေမှု အခြေအနေကို စစ်ဆေးပါ။';
            await createLearnerNotification(tx, {
              userId: row.userId,
              category: 'UPDATES',
              kind: 'PAYMENT_REVIEW',
              titleEn,
              titleMy,
              bodyEn: feedback || fallbackEn,
              bodyMy: feedback || fallbackMy,
              referenceId: id,
              metadata: { status },
            });
          }
        }
        return { id, status };
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002' &&
          Array.isArray(error.meta?.target) && error.meta.target.some((field) =>
            field === 'verifiedReference' || field === 'receiptFingerprint')) throw this.duplicate();
      throw error;
    }
  }

  private duplicate() {
    return new ConflictException({ code: 'DUPLICATE_RECEIPT', message: 'A payment already used this receipt identity. Compare the original recipient records.' });
  }

  private async grant(tx: Prisma.TransactionClient, row: Prisma.PaymentSubmissionGetPayload<{ select: typeof adminView }>, actor: string, now: Date) {
    const packageSnapshot = input.snapshot.parse(row.productSnapshot);
    const prior = packageSnapshot.durationDays === null ? null : await tx.userEntitlement.findFirst({
      where: { userId: row.userId, productId: row.productId, scope: packageSnapshot.scope, scopeKey: packageSnapshot.scopeKey,
        status: 'ACTIVE', startsAt: { lte: now }, expiresAt: { gt: now } }, orderBy: { expiresAt: 'desc' },
    });
    const expiresAt = packageSnapshot.durationDays === null ? null : new Date(
      (prior?.expiresAt ?? now).getTime() + packageSnapshot.durationDays * day);
    await tx.userEntitlement.create({ data: { userId: row.userId, productId: row.productId, sourceSubmissionId: row.id,
      name: packageSnapshot.name, scope: packageSnapshot.scope, scopeKey: packageSnapshot.scopeKey,
      startsAt: now, expiresAt, grantedBy: actor } });
  }

  private visibility(actor: string, codes: string[]): Prisma.PaymentSubmissionWhereInput {
    requireCode(codes, p.paymentRead);
    return { status: { not: 'DRAFT' }, ...(!codes.includes(p.manageAdmin) && {
      userId: { not: actor }, OR: [{ assignedReviewerId: actor }, { assignedReviewerId: null, status: 'SUBMITTED' }],
    }) };
  }

  private async adminPayment(tx: Prisma.TransactionClient, actor: string, id: string, codes: string[]) {
    const row = await tx.paymentSubmission.findFirst({ where: { AND: [{ id }, this.visibility(actor, codes)] }, select: adminView });
    if (!row) throw new NotFoundException('Payment request not found');
    return row;
  }

  private async event(tx: Prisma.TransactionClient, actorId: string, submissionId: string, requestId: string, previousStatus: PaymentStatus,
    newStatus: PaymentStatus, decision: string, details: ReviewDetails = {}) {
    const event = await tx.paymentReviewEvent.create({ data: { submissionId, requestId, actorId, previousStatus, newStatus, decision, ...details } });
    await paymentAudit(tx, actorId, 'payment.' + decision, submissionId, requestId, { previousStatus, newStatus });
    return event;
  }
}

function packageSnapshot({ sku, name, descriptionMm, descriptionEn, priceMmk, scope, scopeKey, durationDays }:
z.infer<typeof input.snapshot>) {
  return { sku, name, descriptionMm, descriptionEn, priceMmk, scope, scopeKey, durationDays };
}
