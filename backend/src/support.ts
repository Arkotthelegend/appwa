import { Body, ConflictException, Controller, Delete, ForbiddenException, Get, Headers, HttpException, Inject, Injectable, NotFoundException, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { audit } from './audit';
import { AuthGuard, codesFor, CurrentUser, type Identity, PermissionGuard, requireCode, Requires } from './auth';
import { BodyContract, id, read } from './contracts';
import { Database } from './database';
import { Entitlements } from './entitlements';
import { createLearnerNotification } from './notifications';
import { PaymentRateLimit } from './payment-controller';
import { pages, ticket, ticketReply } from './payment-contracts';
import { paymentAudit } from './payments';
import { permissions as p } from './permissions';
import { SupportAi } from './support-ai';
import { chatInput, SupportChat } from './support-chat';
import { isPlaySafeSupportText, type SupportDistribution } from './support-guides';
import { faqAdminQuery, faqChange, faqCreate, faqPublicQuery, SupportKnowledge } from './support-knowledge';

const ticketPage = (offset: number) => ({ skip: offset, take: 21, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] } as const);
const ticketStatus = z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED']);
const inboxQuery = pages.extend({ status: ticketStatus.optional(), assignment: z.enum(['mine', 'unassigned']).optional(),
  summary: z.literal('true').optional() });
const ticketChange = z.strictObject({ status: ticketStatus, assignedToId: id.nullable(), version: z.number().int().min(1).max(2_147_483_646) });
const aiSettings = z.strictObject({ enabled: z.boolean() });
const paymentTicketCategories = ['ACCESS', 'REVIEW'];
function learnerTicket(row: { id: string; category: string; message: string; response: string | null; createdAt: Date; status: string }) {
  const { id, category, message, response, createdAt, status } = row;
  return { id, category, message, response, createdAt, status };
}

@Injectable()
export class Support {
  constructor(@Inject(Database) private readonly db: Database, @Inject(Entitlements) private readonly entitlements: Entitlements) {}

  async context(userId: string, source?: 'ANDROID_REFERENCE') {
    const [access, reviews] = await Promise.all([
      this.entitlements.mine(userId),
      this.db.paymentSubmission.findMany({ where: { userId, source, status: { notIn: ['DRAFT', 'CANCELLED'] } },
        orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }], take: 5,
        select: { id: true, status: true, updatedAt: true } }),
    ]);
    // Android gets structured status only. Staff free text stays in the authenticated portal.
    return { access: { access: access.access, checkedAt: access.checkedAt, active: access.active }, reviews };
  }

  updateTicket(actor: string, id: string, input: z.infer<typeof ticketChange>) {
    return this.db.serializable(async (tx) => {
      const codes = await codesFor(tx, actor);
      requireCode(codes, p.support);
      const row = await tx.supportTicket.findUnique({ where: { id } });
      if (!row) throw new NotFoundException('Support ticket not found');
      if (paymentTicketCategories.includes(row.category)) requireCode(codes, p.paymentRead);
      if (row.version !== input.version) throw new ConflictException('Ticket changed. Reload the inbox.');
      if (row.response && input.status !== 'RESOLVED') throw new ConflictException('A replied ticket is resolved');
      if (input.assignedToId) {
        const assignee = await codesFor(tx, input.assignedToId);
        requireCode(assignee, p.support);
        if (paymentTicketCategories.includes(row.category)) requireCode(assignee, p.paymentRead);
      }
      const saved = await tx.supportTicket.update({ where: { id }, data: {
        status: input.status, assignedToId: input.assignedToId, version: { increment: 1 },
        closedAt: input.status === 'RESOLVED' ? row.closedAt ?? new Date() : null,
      } });
      await audit(tx, actor, 'support.ticket.update', 'support.ticket', id, { status: input.status, assignedToId: input.assignedToId });
      return saved;
    });
  }

  staff() {
    return this.db.appUser.findMany({ where: {
      roles: { some: { role: { permissions: { some: { permissionCode: p.support } } } } },
    }, select: { id: true, displayName: true, email: true }, orderBy: { id: 'asc' }, take: 100 });
  }

  async list(userId: string, offset: number) {
    const paging = ticketPage(offset);
    const rows = await this.db.supportTicket.findMany({ ...paging, orderBy: [...paging.orderBy], where: { userId } });
    return { items: rows.slice(0, 20).map(learnerTicket), next: rows.length > 20 ? offset + 20 : null };
  }

  async inbox(actor: string, offset: number, status?: string, assignedToId?: string | null, summary = false) {
    const canReadPayments = (await codesFor(this.db, actor)).includes(p.paymentRead);
    const paging = ticketPage(offset);
    const rows = await this.db.supportTicket.findMany({
      ...paging,
      orderBy: [...paging.orderBy],
      where: { status, assignedToId, category: canReadPayments ? undefined : { notIn: paymentTicketCategories } },
      include: {
        user: { select: { displayName: true, email: true } },
        assignedTo: { select: { displayName: true, email: true } },
      },
    });
    const next = rows.length > 20 ? offset + 20 : null;
    const items = rows.slice(0, 20);
    if (summary) return { items: items.map(({ id, category, message, status, createdAt, assignedToId, user, assignedTo }) =>
      ({ id, category, message, status, createdAt, assignedToId, user, assignedTo })), next };
    return { items: canReadPayments ? await Promise.all(items.map((row) => this.withContext(row))) : items, next };
  }

  async ticket(actor: string, id: string) {
    const row = await this.db.supportTicket.findUnique({
      where: { id },
      include: {
        user: { select: { displayName: true, email: true } },
        assignedTo: { select: { displayName: true, email: true } },
      },
    });
    if (!row) throw new NotFoundException('Support ticket not found');
    const codes = await codesFor(this.db, actor);
    if (paymentTicketCategories.includes(row.category)) requireCode(codes, p.paymentRead);
    return codes.includes(p.paymentRead) ? this.withContext(row) : row;
  }

  private async withContext<T extends { userId: string }>(row: T) {
    const context = await this.context(row.userId);
    return { ...row, access: context.access.access, reviewStatus: context.reviews[0]?.status ?? null };
  }

  create(userId: string, input: z.infer<typeof ticket>) {
    return this.db.serializable(async (tx) => {
      const prior = await tx.supportTicket.findUnique({ where: { userId_requestId: { userId, requestId: input.requestId } } });
      if (prior) return prior;
      if (await tx.supportTicket.count({ where: { userId, createdAt: { gte: new Date(Date.now() - 86_400_000) } } }) >= 5) {
        throw new HttpException('Daily support request limit reached', 429);
      }
      return tx.supportTicket.create({ data: { userId, ...input } });
    }, true);
  }

  reply(actor: string, id: string, input: z.infer<typeof ticketReply>) {
    return this.db.serializable(async (tx) => {
      const codes = await codesFor(tx, actor);
      requireCode(codes, p.support);
      const row = await tx.supportTicket.findUnique({ where: { id } });
      if (!row) throw new NotFoundException('Support ticket not found');
      if (paymentTicketCategories.includes(row.category)) requireCode(codes, p.paymentRead);
      const action = 'support.reply';
      if (await tx.paymentAuditLog.findUnique({ where: { actorId_action_entityId_requestId: {
        actorId: actor, action, entityId: id, requestId: input.requestId,
      } } })) return row;
      if (row.closedAt) throw new ConflictException('Support ticket closed');
      if (row.assignedToId && row.assignedToId !== actor) throw new ForbiddenException('Ticket is assigned to another support agent');
      const updated = await tx.supportTicket.update({ where: { id }, data: {
        response: input.response, closedAt: new Date(), status: 'RESOLVED', assignedToId: actor, version: { increment: 1 },
      } });
      await paymentAudit(tx, actor, action, id, input.requestId);
      await createLearnerNotification(tx, {
        userId: row.userId,
        category: 'UPDATES',
        kind: 'SUPPORT_REPLY',
        titleEn: 'Admin replied to your support request',
        titleMy: 'အကူအညီတောင်းဆိုချက်ကို အက်ဒမင်မှ အကြောင်းပြန်ထားပါသည်',
        bodyEn: input.response.trim().slice(0, 400),
        bodyMy: input.response.trim().slice(0, 400),
        referenceId: row.id,
      });
      return updated;
    }, true);
  }
}

@ApiTags('customer support')
@ApiBearerAuth()
@UseGuards(AuthGuard, PaymentRateLimit)
@Controller('v1/support')
export class SupportController {
  constructor(@Inject(Support) private readonly support: Support, @Inject(SupportKnowledge) private readonly knowledge: SupportKnowledge,
    @Inject(SupportChat) private readonly chat: SupportChat, @Inject(SupportAi) private readonly ai: SupportAi) {}

  @Get('context')
  async context(@CurrentUser() user: Identity, @Headers('x-reed-distribution') distribution?: string) {
    const dist: SupportDistribution = distribution?.trim().toLowerCase() === 'play' ? 'play' : 'beta';
    const [context, faqs] = await Promise.all([this.support.context(user.id), this.knowledge.legacyList()]);
    const filtered = dist === 'play' ? faqs.filter((row) => isPlaySafeSupportText(row.answer)) : faqs;
    return { ...context, faqs: filtered };
  }

  @Get('faqs')
  async faqs(@Query() query: unknown, @Headers('x-reed-distribution') distribution?: string) {
    const dist: SupportDistribution = distribution?.trim().toLowerCase() === 'play' ? 'play' : 'beta';
    const page = await this.knowledge.learnerList(read(faqPublicQuery, query));
    if (dist !== 'play') return page;
    return { ...page, items: page.items.filter((row) => isPlaySafeSupportText(row.answer)) };
  }

  @Post('chat')
  @BodyContract(chatInput)
  send(
    @CurrentUser() user: Identity,
    @Body() body: unknown,
    @Headers('x-reed-support-entry') entry?: string,
    @Headers('x-reed-distribution') distribution?: string,
  ) {
    const origin = entry === 'account' || entry === 'help' ? entry : undefined;
    const dist: SupportDistribution = distribution?.trim().toLowerCase() === 'play' ? 'play' : 'beta';
    return this.chat.send(user.id, read(chatInput, body), (owner, source) => this.support.context(owner, source), origin, dist);
  }

  @Get('conversations')
  conversations(@CurrentUser() user: Identity, @Query() query: unknown) {
    return this.chat.list(user.id, read(pages, query).offset);
  }

  @Get('conversations/:id')
  conversation(@CurrentUser() user: Identity, @Param('id') conversationId: string) {
    return this.chat.conversation(user.id, read(id, conversationId));
  }

  @Delete('conversations/:id')
  clear(@CurrentUser() user: Identity, @Param('id') conversationId: string) {
    return this.chat.clear(user.id, read(id, conversationId));
  }

  @Get('usage')
  usage(@CurrentUser() user: Identity) { return this.ai.usage(user.id); }

  @Get(['tickets', 'tickets/me'])
  @ApiQuery({ name: 'offset', type: Number, required: false })
  list(@CurrentUser() user: Identity, @Query() query: unknown) {
    return this.support.list(user.id, read(pages, query).offset);
  }

  @Post('tickets')
  @BodyContract(ticket)
  async create(@CurrentUser() user: Identity, @Body() body: unknown) {
    return learnerTicket(await this.support.create(user.id, read(ticket, body)));
  }
}

@ApiTags('admin support')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard, PaymentRateLimit)
@Requires(p.support)
@Controller('v1/admin/support')
export class SupportAdminController {
  constructor(@Inject(Support) private readonly support: Support, @Inject(SupportKnowledge) private readonly knowledge: SupportKnowledge,
    @Inject(SupportAi) private readonly ai: SupportAi) {}

  @Get('tickets')
  @ApiQuery({ name: 'offset', type: Number, required: false })
  list(@CurrentUser() user: Identity, @Query() query: unknown) {
    const { offset, status, assignment, summary } = read(inboxQuery, query);
    return this.support.inbox(user.id, offset, status,
      assignment === 'mine' ? user.id : assignment === 'unassigned' ? null : undefined, summary === 'true');
  }

  @Get('tickets/:id')
  ticket(@CurrentUser() user: Identity, @Param('id') ticketId: string) { return this.support.ticket(user.id, read(id, ticketId)); }

  @Get('staff')
  staff() { return this.support.staff(); }

  @Patch('tickets/:id')
  @BodyContract(ticketChange)
  updateTicket(@CurrentUser() user: Identity, @Param('id') ticketId: string, @Body() body: unknown) {
    return this.support.updateTicket(user.id, read(id, ticketId), read(ticketChange, body));
  }

  @Post('tickets/:id/reply')
  @BodyContract(ticketReply)
  reply(@CurrentUser() user: Identity, @Param('id') ticketId: string, @Body() body: unknown) {
    return this.support.reply(user.id, read(id, ticketId), read(ticketReply, body));
  }

  @Get('faqs')
  faqs(@Query() query: unknown) { return this.knowledge.adminList(read(faqAdminQuery, query)); }

  @Post('faqs')
  @BodyContract(faqCreate)
  createFaq(@CurrentUser() user: Identity, @Body() body: unknown) {
    return this.knowledge.create(user.id, read(faqCreate, body));
  }

  @Patch('faqs/:id')
  @BodyContract(faqChange)
  changeFaq(@CurrentUser() user: Identity, @Param('id') faqId: string, @Body() body: unknown) {
    return this.knowledge.change(user.id, read(id, faqId), read(faqChange, body));
  }

  @Get('ai-usage')
  report() { return this.ai.report(); }

  @Patch('ai-settings')
  @BodyContract(aiSettings)
  settings(@CurrentUser() user: Identity, @Body() body: unknown) {
    return this.ai.setEnabled(user.id, read(aiSettings, body).enabled);
  }
}
