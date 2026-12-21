import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule, configureApp } from '../src/app';
import { ENV, loadEnvironment } from '../src/config';
import { Database } from '../src/database';
import { FirebaseAuth } from '../src/auth';
import { checkEvidence, EvidenceStore, maxEvidenceBytes } from '../src/payment-evidence';
import { LearningClock } from '../src/learning-clock';

describe('receipt image validation', () => {
  it('accepts static JPEG, PNG and WebP, verifies decoding and rejects mismatched MIME and large uploads', async () => {
    const image = sharp({ create: { width: 12, height: 12, channels: 3, background: '#0d4f35' } });
    for (const format of ['jpeg', 'png', 'webp'] as const) {
      const buffer = await image.clone().toFormat(format).toBuffer();
      const saved = await checkEvidence({ buffer, mimetype: 'image/' + format, size: buffer.length }, maxEvidenceBytes);
      expect(saved.hash).toMatch(/^[a-f0-9]{64}$/);
      expect((await sharp(saved.bytes).metadata()).format).toBe('webp');
      if (format === 'png') {
        await expect(checkEvidence({ buffer, mimetype: 'image/jpeg', size: buffer.length }, maxEvidenceBytes)).rejects.toThrow();
        await expect(checkEvidence({ buffer, mimetype: 'image/png', size: buffer.length }, 1)).rejects.toMatchObject({ status: 413 });
      }
    }
  });
});

describe.skipIf(process.env.RUN_DB_TESTS !== '1')('manual payments with PostgreSQL and simulated providers', () => {
  let app: INestApplication;
  let db: Database;
  let png: Buffer;
  let subject: string;
  let premiumRevision: string;
  let freeRevision: string;
  let premiumAsset: string;
  let productId: string;
  let firstDraft: string;
  let firstEvidence: string;
  let uploadRequestId: string;
  let firstGrant: string;
  let firstExpiry: string;
  let secondGrant: string;
  const prefix = randomUUID().slice(0, 8);
  const sku = 'TEST_' + prefix.toUpperCase();
  const ids = { root: randomUUID(), reviewer: randomUUID(), second: randomUUID(), content: randomUUID(),
    learner: randomUUID(), stranger: randomUUID(), support: randomUUID(), referenceLearner: randomUUID(),
    referenceReviewer: randomUUID(), membershipLearner: randomUUID(), membershipReviewer: randomUUID(), productManager: randomUUID(),
    planBuyer: randomUUID(), planReviewer: randomUUID(), salesBuyer: randomUUID(), salesRepeatBuyer: randomUUID() };
  const project = 'payment-integration';
  const auth = (actor: keyof typeof ids) => ['Authorization', 'Bearer fixture.' + prefix + actor + '.signature'] as const;
  const data = { sku, name: 'သင်္ချာ Premium', descriptionMm: 'မေးခွန်းအစုကို လေ့ကျင့်နိုင်ပါသည်။',
    descriptionEn: 'Access the practice collection.', priceMmk: 3000, scope: 'PACK', scopeKey: sku, durationDays: 30, isActive: true };
  const objects = new Map<string, Buffer>();
  let failNextUpload = false;
  const fakeStore = {
    put: vi.fn(async (path: string, body: Buffer) => {
      if (failNextUpload) {
        failNextUpload = false;
        const { ServiceUnavailableException } = await import('@nestjs/common');
        throw new ServiceUnavailableException();
      }
      objects.set(path, body);
    }),
    get: vi.fn(async (path: string) => {
      if (!objects.has(path)) throw new Error('Fixture evidence missing');
      return objects.get(path)!;
    }),
    remove: vi.fn(async (path: string) => { objects.delete(path); }),
  };
  const api = () => request(app.getHttpServer());
  const payment = (id: string) => '/v1/payments/submissions/' + id;
  const review = (id: string, suffix = '') => '/v1/admin/payments/' + id + suffix;
  const paidAt = '2025-06-22T01:02:03.000Z';
  const approval = (reference?: string, receivedAt = paidAt) => ({
    requestId: randomUUID(), verifiedReference: reference, receivedAt, verifiedAmountMmk: 3000,
    notes: 'Compared with the simulated recipient ledger.', referenceUnavailableReviewed: reference ? undefined : true,
    checklist: { recipientHistory: true, amountMatches: true, submissionMatches: true, priorUseChecked: true, discrepanciesResolved: true },
  });
  const details = (requestId: string = randomUUID()) => ({ requestId, amountClaimedMmk: 3000, paymentDate: paidAt,
    claimedReference: 'proof-' + prefix, confirmed: true, senderPhoneLast4: '1234' });
  const upload = (id: string, fields: Record<string, unknown>, screenshot = png, mime = 'image/png', actor: keyof typeof ids = 'learner') =>
    api().post(payment(id) + '/evidence').set(...auth(actor)).field('details', JSON.stringify(fields))
      .attach('screenshot', screenshot, { filename: 'receipt.png', contentType: mime });
  const assign = (id: string, actor: 'reviewer' | 'second' = 'reviewer') =>
    api().patch(review(id, '/assign')).set(...auth(actor)).send({ requestId: randomUUID() });

  async function startDraft(actor: keyof typeof ids = 'learner', requestId = randomUUID()) {
    const current = await db.premiumProduct.findUniqueOrThrow({ where: { id: productId } });
    return api().post('/v1/payments/submissions').set(...auth(actor)).send({ productId, requestId, version: current.version }).expect(201);
  }

  beforeAll(async () => {
    vi.stubEnv('FIREBASE_PROJECT_ID', project);
    vi.stubEnv('FIREBASE_API_KEY', 'fixture_key_without_real_credentials');
    vi.stubEnv('SUPABASE_STORAGE_URL', 'https://phase7-fixture.supabase.co');
    vi.stubEnv('SUPABASE_STORAGE_KEY', 'fixture_key_without_real_credentials');
    vi.stubEnv('ENABLE_SWAGGER', 'true');
    vi.stubEnv('AI_PROVIDER', 'mock');
    vi.stubEnv('AI_ENABLED', 'true');
    vi.stubEnv('AI_FALLBACK_ENABLED', 'true');
    vi.stubEnv('AI_CONVERSATION_ENABLED', 'true');
    vi.stubEnv('CURRICULUM_REQUIRED', 'false');
    const env = loadEnvironment();
    const module = await Test.createTestingModule({ imports: [AppModule] }).overrideProvider(ENV).useValue(env)
      .overrideProvider(FirebaseAuth).useValue({ verify: async (token: string) => ({ uid: token.split('.')[1] }) })
      .overrideProvider(EvidenceStore).useValue(fakeStore).compile();
    app = module.createNestApplication();
    configureApp(app, env);
    await app.init();
    db = app.get(Database);
    await db.appUser.createMany({ data: Object.entries(ids).map(([actor, id]) => ({ id, firebaseUid: prefix + actor, firebaseProjectId: project })) });
    await db.userRole.createMany({ data: [
      { userId: ids.root, roleCode: 'SUPER_ADMIN' }, { userId: ids.reviewer, roleCode: 'SUPER_ADMIN' },
      { userId: ids.second, roleCode: 'SUPER_ADMIN' }, { userId: ids.support, roleCode: 'ADMIN' },
      { userId: ids.referenceReviewer, roleCode: 'SUPER_ADMIN' },
      { userId: ids.membershipReviewer, roleCode: 'SUPER_ADMIN' },
      { userId: ids.productManager, roleCode: 'SUPER_ADMIN' },
      { userId: ids.planReviewer, roleCode: 'SUPER_ADMIN' },
      { userId: ids.content, roleCode: 'ADMIN' },
    ] });
    const topic = await db.topic.create({ data: { name: 'Chapter 1', chapterNumber: 1, subject: { create: { name: 'ငွေပေးချေမှု ' + prefix } } } });
    subject = topic.subjectId;
    const later = await db.topic.create({ data: { name: 'Chapter 2', chapterNumber: 2, subjectId: subject } });
    png = await sharp({ create: { width: 8, height: 8, channels: 3, background: '#183e32' } }).png().toBuffer();
    const bytes = await sharp(png).webp().toBuffer();
    premiumAsset = (await db.questionAsset.create({ data: { ownerId: ids.root, mime: 'image/webp', alt: 'private', bytes: new Uint8Array(bytes) } })).id;
    async function publish(isPremium: boolean) {
      const topicId = isPremium ? later.id : topic.id;
      const question = await db.question.create({ data: { topicId } });
      if (isPremium) await api().patch('/v1/admin/questions/' + question.id + '/access').set(...auth('content'))
        .send({ isPremium, premiumPackCode: sku }).expect(200);
      const rev = await db.questionRevision.create({ data: {
        questionId: question.id, topicId, number: 1, prompt: isPremium ? 'Protected Burmese မြန်မာ' : 'Free practice',
        explanation: 'Answer explanation', status: 'PUBLISHED', publishedAt: new Date(), approvedAt: new Date(),
        publisherId: ids.root, reviewerId: ids.content, type: 'SINGLE_CHOICE',
        ...(isPremium && { imageId: premiumAsset }), options: { create: [
          { position: 0, text: 'Yes', isCorrect: true }, { position: 1, text: 'No', isCorrect: false },
        ] },
      } });
      await db.question.update({ where: { id: question.id }, data: { publishedRevisionId: rev.id, headRevisionId: rev.id } });
      return rev.id;
    }
    freeRevision = await publish(false);
    premiumRevision = await publish(true);
  }, 30_000);

  afterAll(async () => { await app?.close(); vi.unstubAllEnvs(); });

  it('reconciles Superadmin sales totals, date buckets, and paginated historical purchases', async () => {
    const recipient = await db.paymentRecipientAccount.create({ data: {
      displayName: 'Sales fixture', transferIdentifier: randomUUID(), maskedIdentifier: '••••', isActive: false, updatedBy: ids.root,
    } });
    const product = await db.premiumProduct.create({ data: {
      ...data, sku: sku + '_SALES', scope: 'ALL', scopeKey: null, name: 'Current name', priceMmk: 5000, isActive: false,
    } });
    const createPurchase = (index: number, transferred: string | null, status: 'APPROVED' | 'ON_HOLD' = 'APPROVED') =>
      db.paymentSubmission.create({ data: {
        requestId: randomUUID(), userId: index < 20 ? ids.salesBuyer : ids.salesRepeatBuyer, productId: product.id,
        recipientId: recipient.id, productSnapshot: { ...data, name: index < 20 ? 'Original plan' : 'Renamed plan' },
        amountExpectedMmk: index < 20 ? 1000 : 2000, status,
        submittedAt: new Date(), claimedReference: 'SALES' + index,
        ...(status === 'APPROVED' && { verificationAt: new Date(), receiptFingerprint: randomUUID().replaceAll('-', '').repeat(2) }),
        source: index % 2 === 0 ? 'SCREENSHOT' : 'ANDROID_REFERENCE',
        ...(transferred && { events: { create: {
          actorId: ids.root, requestId: randomUUID(), previousStatus: 'UNDER_REVIEW', newStatus: status,
          decision: status === 'APPROVED' ? 'approve' : 'hold', verifiedAmountMmk: index < 20 ? 1000 : 2000,
          verificationConfirmed: status === 'APPROVED', metadata: { receivedAt: transferred },
        } } }),
      } });
    const recent = await Promise.all(Array.from({ length: 21 }, (_, index) =>
      createPurchase(index, index < 20 ? '2025-04-30T17:29:59.000Z' : '2025-04-30T17:30:00.000Z')));
    const undated = await createPurchase(21, null);
    await createPurchase(22, '2025-04-30T17:30:00.000Z', 'ON_HOLD');
    const endpoint = '/v1/admin/payment-sales';
    const range = '?period=custom&from=2025-04-30&to=2025-05-01';
    const sales = (suffix: string) => api().get(endpoint + suffix).set(...auth('root'));
    await api().get(endpoint).expect(401);
    await api().get(endpoint).set(...auth('content')).expect(403);
    await api().get(endpoint).set(...auth('learner')).expect(403);
    await sales('?period=custom&from=2025-05-01&to=2025-04-30').expect(400);
    const { body: report } = await sales(range + '&productId=' + product.id).expect(200);
    expect(report).toMatchObject({
      salesMmk: 22_000, purchases: 21, buyers: 2, undated: 0, next: 20,
      plans: [{ id: product.id, name: 'Renamed plan', salesMmk: 22_000, purchases: 21 }],
      trend: [{ date: '2025-04-30', salesMmk: 20_000 }, { date: '2025-05-01', salesMmk: 2000 }],
    });
    expect(report.items).toHaveLength(20);
    expect(report.items[0]).toMatchObject({ id: recent[20]!.id, plan: 'Renamed plan', date: '2025-05-01' });
    const { body: secondPage } = await sales(range + '&productId=' + product.id + '&offset=20').expect(200);
    expect(secondPage).toMatchObject({ next: null, items: [{ plan: 'Original plan', date: '2025-04-30', salesMmk: 1000 }] });
    expect(new Set([...report.items, ...secondPage.items].map(item => item.id)).size).toBe(21);
    await sales(range + '&summary=1').expect(200, { salesMmk: 22_000, purchases: 21, buyers: 2, undated: 0 });
    await sales('?period=custom&from=2025-05-02&to=2025-05-02').expect(200, {
      salesMmk: 0, purchases: 0, buyers: 0, undated: 0, granularity: 'day', plans: [], trend: [], items: [], next: null,
    });
    const { body: historical } = await sales('?period=all&productId=' + product.id + '&offset=20').expect(200);
    expect(historical.undated).toBeGreaterThanOrEqual(1);
    expect(historical.items).toContainEqual(expect.objectContaining({ id: undated.id, date: null, salesMmk: 2000 }));
    await api().get(review(recent[20]!.id)).set(...auth('root')).expect(200);
  });

  it('stores optional package covers with versioned details and serves only active covers publicly', async () => {
    const products = '/v1/admin/products';
    const fields = { ...data, sku: sku + '_COVER', scope: 'ALL', scopeKey: null, isActive: false };
    const manager = auth('productManager');
    const create = (bytes: Buffer) => api().post(products).set(...manager).field('details', JSON.stringify(fields))
      .attach('image', bytes, { filename: 'cover.png', contentType: 'image/png' });
    await create(Buffer.from('invalid')).expect(400);
    const { body: draft } = await create(png).expect(201);
    expect(draft).toMatchObject({ hasImage: true, version: 1 });
    const admin = products + '/' + draft.id;
    const publicProduct = '/v1/products/' + draft.id;
    await api().get(publicProduct + '/image').expect(404);
    await api().get(admin + '/image').set(...auth('learner')).expect(403);
    const image = await api().get(admin + '/image').set(...manager).expect('Content-Type', 'image/webp').expect(200);
    expect((await sharp(image.body).metadata()).format).toBe('webp');
    await api().patch(admin).set(...manager).send({ ...fields, isActive: true, version: 1 }).expect(200);
    await api().get(publicProduct + '/image').expect('Content-Type', 'image/webp').expect(200);
    const options = await api().get('/v1/payments/references/options').set(...auth('stranger')).expect(200);
    expect(options.body.products).toContainEqual(expect.objectContaining({
      id: draft.id, hasImage: true, durationDays: fields.durationDays, descriptionMm: fields.descriptionMm, descriptionEn: fields.descriptionEn,
    }));
    await api().patch(admin).set(...manager).send({ ...fields, removeImage: true, version: 1 }).expect(409);
    await api().get(publicProduct + '/image').expect(200);
    const removed = await api().patch(admin).set(...manager).send({ ...fields, removeImage: true, version: 2 }).expect(200);
    expect(removed.body.hasImage).toBe(false);
    await api().get(admin + '/image').set(...manager).expect(404);
  });

  it('authorizes the portal, snapshots server pricing, and deduplicates draft retries', async () => {
    const spec = await api().get('/docs/openapi.json').expect(200);
    expect(spec.body.paths['/v1/payments/submissions/{id}/evidence']).toBeDefined();
    await api().post('/v1/payments/submissions').send({}).expect(401);
    await api().get('/v1/entitlements/me/status').expect(401);
    await api().post('/v1/admin/products').set(...auth('content')).send(data).expect(403);
    const product = await api().post('/v1/admin/products').set(...auth('root')).send(data).expect(201);
    productId = product.body.id;
    await api().post('/v1/admin/payment-recipients').set(...auth('root')).send({
      displayName: 'Simulated receiver', transferIdentifier: '091' + String(parseInt(prefix, 16)).slice(0, 7).padEnd(7, '0'),
      requestId: randomUUID(), isActive: true,
    }).expect(201);
    await api().get('/v1/products/' + productId).expect(200);
    const base = { productId, requestId: randomUUID(), version: 1 };
    await api().post('/v1/payments/submissions').set(...auth('learner')).send({ ...base, productId: randomUUID() }).expect(404);
    await api().post('/v1/payments/submissions').set(...auth('learner')).send({ ...base, amountExpectedMmk: 1, userId: ids.stranger }).expect(400);
    const results = await Promise.all([startDraft('learner', base.requestId), startDraft('learner', base.requestId)]);
    expect(results[1].body.id).toBe(results[0].body.id);
    firstDraft = results[0].body.id;
    expect(results[0].body).toMatchObject({ status: 'DRAFT', amountExpectedMmk: 3000, productSnapshot: { name: data.name, scopeKey: sku } });
    await api().patch('/v1/admin/products/' + productId).set(...auth('root')).send({ ...data, priceMmk: 3500, version: 1 }).expect(200);
    await api().post('/v1/payments/submissions').set(...auth('learner')).send({ ...base, requestId: randomUUID() }).expect(409);
    expect((await api().get(payment(firstDraft)).set(...auth('learner')).expect(200)).body.amountExpectedMmk).toBe(3000);
    await api().patch('/v1/admin/products/' + productId).set(...auth('root')).send({ ...data, version: 2 }).expect(200);
  });

  it('recovers from a failed upload and controls private evidence by owner and reviewer assignment', async () => {
    uploadRequestId = randomUUID();
    const fields = details(uploadRequestId);
    await upload(firstDraft, fields, Buffer.from('fake'), 'image/png').expect(400);
    await upload(firstDraft, fields, png, 'image/jpeg').expect(400);
    await upload(firstDraft, fields, png, 'image/png', 'stranger').expect(404);
    failNextUpload = true;
    await upload(firstDraft, fields).expect(503);
    expect((await api().get(payment(firstDraft)).set(...auth('learner')).expect(200)).body.status).toBe('DRAFT');
    const submitted = await upload(firstDraft, fields).expect(201);
    firstEvidence = submitted.body.evidence[0].id;
    expect(submitted.body).toMatchObject({ status: 'SUBMITTED', amountExpectedMmk: 3000, amountClaimedMmk: 3000 });
    expect(JSON.stringify(submitted.body)).not.toContain('.webp');
    expect((await upload(firstDraft, fields).expect(201)).body.evidence).toHaveLength(1);
    const ownerEvidence = payment(firstDraft) + '/evidence/' + firstEvidence;
    await api().get(ownerEvidence).expect(401);
    await api().get(ownerEvidence).set(...auth('stranger')).expect(404);
    await api().get(ownerEvidence).set(...auth('learner')).expect('Content-Type', /image\/webp/).expect('Cache-Control', 'no-store').expect(200);
    await api().get(review(firstDraft, '/evidence/' + firstEvidence)).set(...auth('content')).expect(403);
    await api().get(review(firstDraft, '/evidence/' + firstEvidence)).set(...auth('reviewer')).expect(200);
    expect((await assign(firstDraft)).status).toBe(200);
    await api().patch(review(firstDraft, '/assign')).set(...auth('root')).send({ requestId: randomUUID(), reviewerId: ids.reviewer }).expect(200);
    await api().get(review(firstDraft, '/evidence/' + firstEvidence)).set(...auth('reviewer')).expect(200);
    await api().post(review(firstDraft, '/approve')).set(...auth('second')).send(approval()).expect(403);
  });

  it('records additional information, rejects a fake receipt and prevents unauthorized fulfillment', async () => {
    const fake = (await startDraft('stranger')).body.id as string;
    await upload(fake, details(), png, 'image/png', 'stranger').expect(201);
    await assign(fake, 'second').then((res) => expect(res.status).toBe(200));
    await api().post(review(fake, '/approve')).set(...auth('content')).send(approval()).expect(403);
    await api().post(review(fake, '/request-info')).set(...auth('second')).send({ requestId: randomUUID(), feedback: 'Please add the full receipt.' }).expect(201);
    expect((await api().get(payment(fake)).set(...auth('stranger')).expect(200)).body.customerFeedback).toBe('Please add the full receipt.');
    await upload(fake, details(), png, 'image/png', 'stranger').expect(409);
    const amended = await upload(fake, { requestId: randomUUID(), notes: 'Additional screenshot attached' }, png, 'image/png', 'stranger').expect(201);
    expect(amended.body).toMatchObject({ status: 'UNDER_REVIEW', amountClaimedMmk: 3000 });
    expect(amended.body.evidence).toHaveLength(2);
    await api().post(review(fake, '/reject')).set(...auth('second')).send({ requestId: randomUUID(), feedback: 'No funds received.' }).expect(201);
    expect(await db.userEntitlement.count({ where: { sourceSubmissionId: fake } })).toBe(0);
    expect((await api().get(review(fake, '/review-history')).set(...auth('second')).expect(200)).body.items.map((e: { decision: string }) => e.decision))
      .toEqual(['reject', 'amend', 'request-info', 'assign', 'submit']);
    expect((await api().get('/v1/admin/payments?status=REJECTED&userId=' + ids.stranger).set(...auth('root')).expect(200)).body.items[0].id).toBe(fake);
    await api().get('/v1/admin/payments').set(...auth('support')).expect(403);
  });

  it('rolls back a failed approval, verifies the checklist and grants once under concurrent retries', async () => {
    const input = approval('KPay-' + prefix);
    await api().post(review(firstDraft, '/approve')).set(...auth('reviewer')).send({ ...input, checklist: {} }).expect(400);
    await api().post(review(firstDraft, '/approve')).set(...auth('reviewer')).send({ ...input, verifiedAmountMmk: 1 }).expect(400);
    // A duplicate audit key forces a database failure after the service attempts to create the entitlement.
    await db.paymentAuditLog.create({ data: { actorId: ids.reviewer, action: 'payment.approve', entityId: firstDraft, requestId: input.requestId } });
    await api().post(review(firstDraft, '/approve')).set(...auth('reviewer')).send(input).expect(409);
    expect(await db.userEntitlement.count({ where: { sourceSubmissionId: firstDraft } })).toBe(0);
    expect((await db.paymentSubmission.findUniqueOrThrow({ where: { id: firstDraft } })).status).toBe('UNDER_REVIEW');
    const decision = { ...input, requestId: randomUUID() };
    await Promise.all([
      api().post(review(firstDraft, '/approve')).set(...auth('reviewer')).send(decision).expect(201),
      api().post(review(firstDraft, '/approve')).set(...auth('reviewer')).send({ ...decision, requestId: randomUUID() }).expect(201),
    ]);
    await api().post(review(firstDraft, '/approve')).set(...auth('reviewer')).send(decision).expect(201);
    const grant = await db.userEntitlement.findUniqueOrThrow({ where: { sourceSubmissionId: firstDraft } });
    firstGrant = grant.id;
    firstExpiry = grant.expiresAt!.toISOString();
    expect(grant.expiresAt!.getTime() - grant.startsAt.getTime()).toBe(30 * 86_400_000);
    const events = await db.paymentReviewEvent.findMany({ where: { submissionId: firstDraft, decision: 'approve' } });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ verificationConfirmed: true, verifiedAmountMmk: 3000 });
    await expect(db.paymentReviewEvent.update({ where: { id: events[0]!.id }, data: { notes: 'overwrite' } })).rejects.toThrow();
    await expect(db.paymentSubmission.update({ where: { id: firstDraft }, data: { amountExpectedMmk: 1 } })).rejects.toThrow();
  });

  it('blocks verified reference or fingerprint reuse and stacks a valid fixed-duration renewal', async () => {
    const duplicate = (await startDraft()).body.id as string;
    await upload(duplicate, details()).expect(201);
    await assign(duplicate).then((res) => expect(res.status).toBe(200));
    const conflict = await api().post(review(duplicate, '/approve')).set(...auth('reviewer')).send(approval('kpay ' + prefix, '2025-06-22T01:02:04.000Z')).expect(409);
    expect(conflict.body.code).toBe('DUPLICATE_RECEIPT');
    await api().post(review(duplicate, '/approve')).set(...auth('reviewer')).send(approval(undefined, '2025-06-22T01:02:03.900Z')).expect(409);
    expect(await db.userEntitlement.count({ where: { sourceSubmissionId: duplicate } })).toBe(0);
    await api().post(review(duplicate, '/approve')).set(...auth('reviewer')).send(approval(undefined, '2025-06-22T01:02:44.000Z')).expect(201);
    const grant = await db.userEntitlement.findUniqueOrThrow({ where: { sourceSubmissionId: duplicate } });
    secondGrant = grant.id;
    expect(grant.expiresAt!.getTime() - Date.parse(firstExpiry)).toBe(30 * 86_400_000);
    const changes = '/v1/admin/entitlements/' + secondGrant;
    const extension = { requestId: randomUUID(), reason: 'Fixture extension', confirmed: true, days: 2 };
    await api().post(changes + '/extend').set(...auth('content')).send(extension).expect(403);
    await api().post(changes + '/extend').set(...auth('root')).send(extension).expect(201);
    await api().post(changes + '/extend').set(...auth('root')).send(extension).expect(201);
    expect((await db.userEntitlement.findUniqueOrThrow({ where: { id: secondGrant } })).expiresAt!.getTime() - grant.expiresAt!.getTime())
      .toBe(2 * 86_400_000);
  });

  it('protects practice, exam, private pack content and assets after expiration or revocation', async () => {
    const packPath = '/v1/offline/packs/ps.' + subject + '.0.v2';
    const freePath = '/v1/offline/packs/s.' + subject + '.0.v2';
    const config = { subjectId: subject, questionCount: 2 };
    const start = (actor: keyof typeof ids, requestId = randomUUID()) =>
      api().post('/v1/practice/sessions').set(...auth(actor)).send({ ...config, requestId });
    const free = await start('stranger').expect(201);
    expect(free.body.items.map((x: { revision: { id: string } }) => x.revision.id)).toEqual([freeRevision]);
    await api().get(packPath + '/manifest').set(...auth('stranger')).expect(403);
    const freePack = await api().get(freePath + '/manifest').set(...auth('stranger')).expect(200);
    expect(freePack.body.items.map((item: { revisionId: string }) => item.revisionId)).toEqual([freeRevision]);
    const count = await api().get('/v1/subjects/premium-access').set(...auth('stranger')).expect(200);
    expect(count.body.find((item: { id: string }) => item.id === subject)).toMatchObject({ lockedCount: 1, availableCount: 1 });
    const requestId = randomUUID();
    const premium = await start('learner', requestId).expect(201);
    const item = premium.body.items.find((x: { revision: { id: string } }) => x.revision.id === premiumRevision);
    expect(item).toBeDefined();
    const exam = await api().post('/v1/exams').set(...auth('learner')).send({ ...config, requestId: randomUUID(), durationMinutes: 5 }).expect(201);
    expect(exam.body.items.some((x: { revision: { id: string } }) => x.revision.id === premiumRevision)).toBe(true);
    const manifest = await api().get(packPath + '/manifest').set(...auth('learner')).expect(200);
    const authorization = manifest.body.authorization;
    expect(authorization.validForMs).toBeGreaterThan(0);
    expect(authorization.validForMs).toBeLessThanOrEqual(86_400_000);
    const chunk = packPath + '/content?version=' + manifest.body.version + '&revisions=' + premiumRevision;
    await api().get(chunk).set(...auth('learner')).expect(200);
    await api().get(chunk).set(...auth('stranger')).expect(403);
    await api().get(packPath + '/assets/' + premiumAsset).set(...auth('learner')).expect(200);
    await api().get(packPath + '/assets/' + premiumAsset).set(...auth('stranger')).expect(404);
    const offlineStart = { eventId: randomUUID(), sessionId: randomUUID(), subjectId: subject, type: 'PRACTICE_START',
      startedAt: new Date(authorization.issuedAtMs).toISOString(), items: [{ itemId: randomUUID(), revisionId: premiumRevision }],
      accessToken: authorization.token };
    const copied = await api().post('/v1/sync/events').set(...auth('stranger')).send({ events: [offlineStart] }).expect(201);
    expect(copied.body.results[0].status).toBe('REJECTED');
    const synced = await api().post('/v1/sync/events').set(...auth('learner')).send({ events: [offlineStart] }).expect(201);
    expect(synced.body.results[0].status).toBe('ACCEPTED');
    await db.userEntitlement.update({ where: { id: firstGrant }, data: {
      startsAt: new Date('2025-01-01T00:00:00Z'), expiresAt: new Date('2025-01-31T00:00:00Z'),
    } });
    await api().post('/v1/admin/entitlements/' + secondGrant + '/revoke').set(...auth('root'))
      .send({ requestId: randomUUID(), reason: 'Fixture reversal', confirmed: true }).expect(201);
    const access = await api().get('/v1/entitlements/me').set(...auth('learner')).expect(200);
    expect(access.body.access).toBe('FREE');
    expect(access.body.items.map((x: { status: string }) => x.status).sort()).toEqual(['EXPIRED', 'REVOKED']);
    await start('learner', requestId).expect(403);
    await api().get(chunk).set(...auth('learner')).expect(403);
    await api().get('/v1/practice/sessions/' + requestId + '/items/' + item.id + '/assets/' + premiumAsset).set(...auth('learner')).expect(404);
    await api().put('/v1/practice/sessions/' + requestId + '/items/' + item.id + '/answer').set(...auth('learner'))
      .send({ optionIds: [item.revision.options[0].id] }).expect(403);
    const historical = await api().post('/v1/exams/' + exam.body.id + '/submit').set(...auth('learner')).expect(201);
    expect(historical.body.result.total).toBe(2);
    expect(historical.body.items.map((x: { revision: { id: string } }) => x.revision.id)).toEqual([freeRevision]);
    expect(historical.body.accessLocked).toBe(true);
  });

  it('keeps support status scoped and removes evidence with append-only audit events', async () => {
    const context = await api().get('/v1/support/context').set(...auth('learner')).expect(200);
    expect(context.body.faqs).toContainEqual(expect.objectContaining({ category: 'APP', language: 'en' }));
    expect(context.body.reviews).toEqual(expect.arrayContaining([expect.objectContaining({ id: firstDraft, status: 'APPROVED' })]));
    expect(JSON.stringify(context.body)).not.toContain('customerFeedback');
    const stranger = await api().get('/v1/support/context').set(...auth('stranger')).expect(200);
    expect(stranger.body.reviews.some((row: { id: string }) => row.id === firstDraft)).toBe(false);
    const question = { conversationId: randomUUID(), requestId: randomUUID(), message: 'What is my payment status?', language: 'en' };
    const status = await api().post('/v1/support/chat').set(...auth('learner')).send(question).expect(201);
    expect(status.body.source).toBe('ACCOUNT');
    expect(status.body.answer).toMatch(/^Your latest payment review status is/);
    expect(JSON.stringify(status.body)).not.toContain(firstDraft);
    const otherStatus = await api().post('/v1/support/chat').set(...auth('stranger'))
      .send({ ...question, conversationId: randomUUID() }).expect(201);
    expect(stranger.body.reviews[0].status).toBe('REJECTED');
    expect(otherStatus.body.answer).toBe('Your latest payment review status is rejected.');
    expect(JSON.stringify(otherStatus.body)).not.toContain(firstDraft);
    const input = { requestId: randomUUID(), category: 'REVIEW', message: 'စစ်ဆေးမှုအကြောင်း သိလိုပါသည်။' };
    const submitted = await api().post('/v1/support/tickets').set(...auth('learner')).send(input).expect(201);
    expect((await api().post('/v1/support/tickets').set(...auth('learner')).send(input).expect(201)).body.id).toBe(submitted.body.id);
    const ticketPath = '/v1/admin/support/tickets/' + submitted.body.id;
    const ordinaryInbox = await api().get('/v1/admin/support/tickets').set(...auth('support')).expect(200);
    expect(ordinaryInbox.body.items).not.toContainEqual(expect.objectContaining({ id: submitted.body.id }));
    await api().get(ticketPath).set(...auth('support')).expect(403);
    await api().patch(ticketPath).set(...auth('support')).send({ version: 1, status: 'IN_PROGRESS', assignedToId: ids.support }).expect(403);
    const tickets = await api().get('/v1/admin/support/tickets').set(...auth('root')).expect(200);
    expect(tickets.body.items.find((row: { id: string }) => row.id === submitted.body.id)).toMatchObject({ reviewStatus: 'APPROVED' });
    const reply = { requestId: randomUUID(), response: 'Checked the fixture.' };
    await api().post(ticketPath + '/reply').set(...auth('support')).send(reply).expect(403);
    await api().post(ticketPath + '/reply').set(...auth('root')).send(reply).expect(201);
    await api().post('/v1/admin/payment-evidence/purge').set(...auth('content')).send({ evidenceId: firstEvidence, confirmed: true }).expect(403);
    await api().post('/v1/admin/payment-evidence/purge').set(...auth('root')).send({ evidenceId: firstEvidence, confirmed: true }).expect(201);
    await api().get(payment(firstDraft) + '/evidence/' + firstEvidence).set(...auth('learner')).expect(404);
    await api().get('/v1/admin/payment-audit').set(...auth('content')).expect(403);
    const audit = await api().get('/v1/admin/payment-audit').set(...auth('root')).expect(200);
    expect(audit.body.items.find((row: { entityId: string; action: string }) => row.entityId === firstEvidence && row.action === 'evidence.delete'))
      .toBeDefined();
  });

  it('reviews Android references without uploads and prevents reusing a verified portal receipt', async () => {
    const route = '/v1/payments/references';
    const learner = auth('referenceLearner');
    const reviewer = auth('referenceReviewer');
    const { version } = await db.premiumProduct.findUniqueOrThrow({ where: { id: productId } });
    const submitted = { productId, version, requestId: randomUUID(), claimedReference: ' code-' + prefix + ' ' };
    const create = (fields = submitted) => api().post(route).set(...learner).send(fields);
    await api().post(route).send(submitted).expect(401);
    await create({ ...submitted, claimedReference: '???' }).expect(400);
    await create({ ...submitted, version: version - 1 }).expect(409);
    const writesBefore = fakeStore.put.mock.calls.length;
    const [first, retry] = await Promise.all([create().expect(201), create().expect(201)]);
    const id = first.body.id as string;
    expect(retry.body.id).toBe(id);
    expect(first.body).toMatchObject({ status: 'SUBMITTED', productName: data.name, referenceEnding: prefix.slice(-4).toUpperCase() });
    expect(first.body).not.toHaveProperty('claimedReference');
    expect(fakeStore.put).toHaveBeenCalledTimes(writesBefore);
    await create({ ...submitted, claimedReference: 'OTHER' }).expect(409);
    expect((await api().get(route).set(...auth('stranger')).expect(200)).body.items).toEqual([]);
    expect((await api().get('/v1/payments/my-submissions').set(...learner).expect(200)).body.items).toEqual([]);
    expect((await api().get('/v1/entitlements/me/status').set(...learner).expect(200)).body.access).toBe('FREE');
    const queue = await api().get('/v1/admin/payments?source=ANDROID_REFERENCE&userId=' + ids.referenceLearner).set(...reviewer).expect(200);
    expect(queue.body.items).toEqual([expect.objectContaining({ id, userId: ids.referenceLearner, source: 'ANDROID_REFERENCE',
      claimedReference: 'CODE' + prefix.toUpperCase(), amountExpectedMmk: 3000, amountClaimedMmk: null, evidence: [] })]);
    await api().patch(review(id, '/assign')).set(...reviewer).send({ requestId: randomUUID() }).expect(200);
    const decide = (path: string, fields: object) => api().post(review(id, path)).set(...reviewer).send(fields);
    await decide('/approve', approval()).expect(400);
    await decide('/approve', approval('WRONG')).expect(400);
    await decide('/request-info', { requestId: randomUUID(), feedback: 'Check the reference.' }).expect(409);
    const reused = (await create({ ...submitted, requestId: randomUUID(), claimedReference: 'KPay-' + prefix }).expect(201)).body.id;
    const verified = approval(submitted.claimedReference, '2025-06-24T01:02:03.000Z');
    await Promise.all([decide('/approve', verified).expect(201), decide('/approve', verified).expect(201)]);
    expect(await db.userEntitlement.count({ where: { sourceSubmissionId: id } })).toBe(1);
    expect((await api().get('/v1/entitlements/me/status').set(...learner).expect(200)).body.access).toBe('PREMIUM');

    await api().patch(review(reused, '/assign')).set(...reviewer).send({ requestId: randomUUID() }).expect(200);
    const duplicate = await api().post(review(reused, '/approve')).set(...reviewer)
      .send(approval('KPay-' + prefix, '2025-06-24T01:02:04.000Z')).expect(409);
    expect(duplicate.body.code).toBe('DUPLICATE_RECEIPT');
    await api().post(review(reused, '/reject')).set(...reviewer)
      .send({ requestId: randomUUID(), feedback: 'This transfer was already used.' }).expect(201);
    const history = await api().get(route).set(...learner).expect(200);
    expect(history.body.items).toHaveLength(2);
    expect(history.body.items).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: reused, status: 'REJECTED', customerFeedback: 'This transfer was already used.' }),
      expect.objectContaining({ id, status: 'APPROVED' }),
    ]));
  });

  it('locks every owned Android plan until its own expiry, including permanent plans', async () => {
    const route = '/v1/payments/references';
    const buyer = auth('planBuyer');
    const reviewer = auth('planReviewer');
    let now = new Date();
    const clock = vi.spyOn(app.get(LearningClock), 'now').mockImplementation(async () => now);
    const options = async (actor: 'planBuyer' | 'stranger' = 'planBuyer') =>
      (await api().get(route + '/options').set(...auth(actor)).expect(200)).body.products;
    const findOption = (items: { id: string }[], id: string) => items.find((item) => item.id === id);
    try {
      const plans = await Promise.all([7, 90, null].map((durationDays) => db.premiumProduct.create({
        data: { ...data, sku: sku + '_PLAN_' + (durationDays ?? 'LIFETIME'), scope: 'ALL', scopeKey: null, durationDays },
      })));
      const initial = await options();
      for (const product of plans) {
        const choice = initial.find((item: { id: string }) => item.id === product.id);
        expect(choice).toMatchObject({ alreadyPurchased: false, quote: expect.any(String) });
        const fields = { productId: product.id, version: product.version, quote: choice.quote,
          requestId: randomUUID(), claimedReference: 'PLAN' + (product.durationDays ?? 'LIFE') + prefix };
        const { body: payment } = await api().post(route).set(...buyer).send(fields).expect(201);
        await api().patch(review(payment.id, '/assign')).set(...reviewer).send({ requestId: randomUUID() }).expect(200);
        const receivedAt = new Date(Date.UTC(2025, 7, 1, 0, product.durationDays ?? 0)).toISOString();
        await api().post(review(payment.id, '/approve')).set(...reviewer)
          .send(approval(fields.claimedReference, receivedAt)).expect(201);
        const blocked = await api().post(route).set(...buyer)
          .send({ ...fields, requestId: randomUUID(), claimedReference: 'RETRY' + fields.claimedReference }).expect(409);
        expect(blocked.body.code).toBe('PLAN_ALREADY_PURCHASED');
      }
      const owned = await options();
      const otherLearner = await options('stranger');
      for (const plan of plans) {
        expect(findOption(owned, plan.id)).toMatchObject({ alreadyPurchased: true, quote: null });
        expect(findOption(otherLearner, plan.id)).toMatchObject({ alreadyPurchased: false, quote: expect.any(String) });
      }
      now = new Date(now.getTime() + 90 * 86_400_000);
      const expired = await options();
      for (const plan of plans) {
        expect(findOption(expired, plan.id)).toMatchObject(plan.durationDays === null
          ? { alreadyPurchased: true, quote: null }
          : { alreadyPurchased: false, quote: expect.any(String) });
      }
    } finally {
      clock.mockRestore();
    }
  });

  it('allows unlimited Chapter 1 practice and unlocks later chapters after verified KPay approval', async () => {
    const env = app.get<ReturnType<typeof loadEnvironment>>(ENV);
    const original = env.MEMBERSHIP_POLICY_ENABLED;
    env.MEMBERSHIP_POLICY_ENABLED = true;
    let now = new Date();
    const clock = vi.spyOn(app.get(LearningClock), 'now').mockImplementation(async () => now);
    const learner = auth('membershipLearner');
    const reviewer = auth('membershipReviewer');
    const status = () => api().get('/v1/membership').set(...learner).expect(200);
    const start = (requestId = randomUUID()) => api().post('/v1/practice/sessions').set(...learner)
      .send({ subjectId: subject, questionCount: 1, requestId });
    const aiWhere = { id: 'support' };
    const aiState = await db.supportAiConfig.findUniqueOrThrow({ where: aiWhere, select: { enabled: true, cooldownUntil: true } });
    try {
      await db.supportAiConfig.update({ where: aiWhere, data: { enabled: true, cooldownUntil: null } });
      const firstId = randomUUID();
      await start(firstId).expect(201);
      await start(firstId).expect(201);
      expect((await status()).body).toMatchObject({ premium: false, remaining: null, resetsAt: null });
      const chapterPath = '/v1/subjects/' + subject + '/topics';
      const topics = () => api().get(chapterPath).set(...learner).expect(200);
      expect((await topics()).body).toMatchObject([
        { chapterNumber: 1, locked: false }, { chapterNumber: 2, locked: true },
      ]);
      const exam = await api().post('/v1/exams').set(...learner)
        .send({ subjectId: subject, questionCount: 1, durationMinutes: 1, requestId: randomUUID() }).expect(201);
      await api().get('/v1/exams/' + exam.body.id).set(...learner).expect(200);
      for (let i = 0; i < 11; i++) {
        const result = await start().expect(201);
        expect(result.body.items[0].revision.id).toBe(freeRevision);
      }
      expect((await api().get('/v1/questions/available-count').set(...learner).query({ subjectId: subject }).expect(200)).body)
        .toEqual({ count: 1 });
      await api().post('/v1/membership/offline').set(...learner)
        .send({ requestId: randomUUID() }).expect(201, { enabled: false });
      const event = { type: 'PRACTICE_START', eventId: randomUUID(), sessionId: randomUUID(), subjectId: subject,
        startedAt: now.toISOString(), items: [{ itemId: randomUUID(), revisionId: freeRevision }] };
      const sync = (input: object) => api().post('/v1/sync/events').set(...learner).send({ events: [input] }).expect(201);
      expect((await sync(event)).body.results[0].status).toBe('ACCEPTED');
      const locked = { ...event, eventId: randomUUID(), sessionId: randomUUID(),
        items: [{ itemId: randomUUID(), revisionId: premiumRevision }] };
      expect((await sync(locked)).body.results[0].code).toBe('REVISION_UNAVAILABLE');

      const help = (everydayChat: boolean) => api().post('/v1/support/chat').set(...learner).send({
        conversationId: randomUUID(), requestId: randomUUID(), message: 'Hello', language: 'en', everydayChat,
      }).expect(201);
      const usage = () => api().get('/v1/support/usage').set(...learner).expect(200);
      expect((await usage()).body).toMatchObject({ enabled: true, conversationEnabled: false, everydayPremiumRequired: true });
      expect((await help(true)).body.notice).toBe('PREMIUM_REQUIRED');
      expect((await help(false)).body.source).toBe('GREETING');

      const product = (await api().post('/v1/admin/products').set(...auth('root'))
        .send({ ...data, sku: sku + '_ALL', scope: 'ALL', scopeKey: null }).expect(201)).body;
      const route = '/v1/payments/references';
      await api().get(route + '/options').expect(401);
      const options = (await api().get(route + '/options').set(...learner).expect(200)).body;
      expect(options.recipient.transferIdentifier).toMatch(/^09/);
      const quoted = options.products.find((item: { id: string }) => item.id === product.id);
      expect(quoted.priceMmk).toBe(3000);
      expect(quoted.alreadyPurchased).toBe(false);
      await api().patch('/v1/admin/products/' + product.id).set(...auth('root'))
        .send({ ...data, sku: product.sku, scope: 'ALL', scopeKey: null, version: product.version, priceMmk: 3500 }).expect(200);
      const newRecipient = (await api().post('/v1/admin/payment-recipients').set(...auth('root')).send({
        displayName: 'Replacement fixture receiver', transferIdentifier: '092' + String(parseInt(prefix, 16)).slice(0, 7).padEnd(7, '0'),
        requestId: randomUUID(), isActive: true,
      }).expect(201)).body;
      expect(newRecipient.id).not.toBe(options.recipient.id);
      const fields = { productId: product.id, version: quoted.version, quote: quoted.quote, requestId: randomUUID(), claimedReference: 'MEMBER' + prefix };
      await api().post(route).set(...auth('stranger')).send(fields).expect(409);
      const id = (await api().post(route).set(...learner).send(fields).expect(201)).body.id;
      const row = await db.paymentSubmission.findUniqueOrThrow({ where: { id } });
      expect(row).toMatchObject({ recipientId: options.recipient.id, amountExpectedMmk: 3000 });
      await api().patch(review(id, '/assign')).set(...reviewer).send({ requestId: randomUUID() }).expect(200);
      const hold = { requestId: randomUUID(), feedback: 'Check your transfer.' };
      await api().post(review(id, '/hold')).set(...auth('second')).send(hold).expect(403);
      await api().post(review(id, '/hold')).set(...reviewer).send(hold).expect(201, { id, status: 'ON_HOLD' });
      await api().post(review(id, '/hold')).set(...reviewer).send(hold).expect(201);
      const notices = () => api().get(route + '/notices').set(...learner).expect(200);
      const unpaid = (await notices()).body;
      expect(unpaid).toMatchObject([{ status: 'ON_HOLD', feedback: hold.feedback }]);
      await api().post(route + '/notices/' + unpaid[0].id + '/seen').set(...auth('stranger')).expect(201);
      expect((await notices()).body).toHaveLength(1);
      const decision = approval(fields.claimedReference, '2025-06-24T01:04:03.000Z');
      const verify = () => api().post(review(id, '/approve')).set(...reviewer).send(decision).expect(201);
      await Promise.all([verify(), verify()]);
      expect(await db.userEntitlement.count({ where: { sourceSubmissionId: id } })).toBe(1);
      expect((await status()).body).toMatchObject({ premium: true, remaining: null });
      expect((await topics()).body).toMatchObject([
        { chapterNumber: 1, locked: false }, { chapterNumber: 2, locked: false },
      ]);
      const slug = randomUUID();
      await db.grammarTopic.create({ data: { slug, title: 'Grammar', rule: 'Free rule',
        items: { create: [{ position: 0, prompt: 'Premium exercise', answer: 'Protected answer' }] } } });
      const grammar = async (headers: typeof learner) => (await api().get('/v1/grammar-notes').set(...headers).expect(200))
        .body.topics.find((t: { id: string }) => t.id === slug);
      expect(await grammar(auth('stranger'))).toMatchObject({ rule: 'Free rule', exerciseCount: 1, items: [] });
      expect(await grammar(learner)).toMatchObject({ rule: 'Free rule', items: [{ q: 'Premium exercise', a: 'Protected answer' }] });
      const monthlyOption = async () => (await api().get(route + '/options').set(...learner).expect(200))
        .body.products.find((item: { id: string }) => item.id === product.id);
      expect(await monthlyOption()).toMatchObject({ alreadyPurchased: true, quote: null });
      const replay = await api().post(route).set(...learner).send(fields).expect(201);
      expect(replay.body.id).toBe(id);
      const duplicateMonthly = await api().post(route).set(...learner)
        .send({ ...fields, requestId: randomUUID(), claimedReference: 'SECOND' + prefix }).expect(409);
      expect(duplicateMonthly.body.code).toBe('PLAN_ALREADY_PURCHASED');
      await start().expect(201);
      expect((await usage()).body).toMatchObject({ conversationEnabled: true });
      expect((await help(true)).body.source).toBe('GREETING');
      const approved = (await notices()).body;
      expect(approved).toMatchObject([{ status: 'APPROVED', feedback: null }]);
      await api().post(route + '/notices/' + approved[0].id + '/seen').set(...learner).expect(201);
      expect((await notices()).body).toEqual([]);
      now = new Date(now.getTime() + 31 * 86_400_000);
      expect((await status()).body).toMatchObject({ premium: false, remaining: null });
      expect((await usage()).body.conversationEnabled).toBe(false);
      const renewedOption = await monthlyOption();
      expect(renewedOption).toMatchObject({ alreadyPurchased: false, quote: expect.any(String) });
      await api().post(route).set(...learner).send({
        ...fields, version: renewedOption.version, quote: renewedOption.quote,
        requestId: randomUUID(), claimedReference: 'AFTER' + prefix,
      }).expect(201);
    } finally {
      clock.mockRestore();
      env.MEMBERSHIP_POLICY_ENABLED = original;
      await db.supportAiConfig.update({ where: aiWhere, data: aiState });
    }
  });

  it('starts and grades typed practice without mixing the questions into MCQ', async () => {
    const actor = auth('stranger');
    const topic = await db.topic.create({ data: { name: 'Unit 1', chapterNumber: 1,
      subject: { create: { name: prefix + ' English', sortOrder: 17 } } } });
    const q = await db.question.create({ data: { topicId: topic.id } });
    const rev = await db.questionRevision.create({ data: {
      topicId: topic.id, questionId: q.id, prompt: 'The sky is b___.', number: 1, tags: ['fill-blank'],
      explanation: '', type: 'SINGLE_CHOICE', status: 'PUBLISHED', publishedAt: new Date(), approvedAt: new Date(),
      options: { create: [{ text: 'blue', position: 0, isCorrect: true }, { text: 'black', position: 1, isCorrect: false }] },
    } });
    await db.question.update({ where: { id: q.id }, data: { publishedRevisionId: rev.id, headRevisionId: rev.id } });
    const filter = { subjectId: topic.subjectId, bank: 'CURRENT', quizType: 'FILL_BLANK' };
    expect((await api().get('/v1/questions/available-count').set(...actor)
      .query({ ...filter, quizType: 'SINGLE_CHOICE' }).expect(200)).body.count).toBe(0);
    for (const [text, correct] of [[' BLUE! ', true], ['red', false]]) {
      const session = (await api().post('/v1/practice/sessions').set(...actor)
        .send({ ...filter, requestId: randomUUID(), questionCount: 1 }).expect(201)).body;
      const path = '/v1/practice/sessions/' + session.id;
      const state = (await api().get(path + '/state').set(...actor).expect(200)).body;
      expect(state.items[0].revision.fillBlank).toBe(true);
      const grade = await api().put(path + '/items/' + state.items[0].id + '/answer').set(...actor).send({ text }).expect(200);
      expect(grade.body.isCorrect).toBe(correct);
    }
  });
});
