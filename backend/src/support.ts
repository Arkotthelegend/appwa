import { Body, ConflictException, Controller, Get, HttpException, Inject, Injectable, NotFoundException, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { z } from 'zod';
import { AuthGuard, codesFor, CurrentUser, type Identity, PermissionGuard, requireCode, Requires } from './auth';
import { BodyContract, id, read } from './contracts';
import { Database } from './database';
import { Entitlements } from './entitlements';
import { PaymentRateLimit } from './payment-controller';
import { pages, ticket, ticketReply } from './payment-contracts';
import { paymentAudit } from './payments';
import { permissions as p } from './permissions';

const ticketPage = (offset: number) => ({ skip: offset, take: 21, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] } as const);

@Injectable()
export class Support {
  constructor(@Inject(Database) private readonly db: Database, @Inject(Entitlements) private readonly entitlements: Entitlements) {}

  async context(userId: string) {
    const [access, reviews] = await Promise.all([
      this.entitlements.mine(userId),
      this.db.paymentSubmission.findMany({ where: { userId, status: { notIn: ['DRAFT', 'CANCELLED'] } },
        orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }], take: 5,
        select: { id: true, status: true, updatedAt: true } }),
    ]);
    // Android gets structured status only. Staff free text stays in the authenticated portal.
    return { access: { access: access.access, checkedAt: access.checkedAt, active: access.active }, reviews };
  }

  async list(userId: string | undefined, offset: number) {
    const paging = ticketPage(offset);
    const rows = await this.db.supportTicket.findMany({ ...paging, orderBy: [...paging.orderBy], where: { userId } });
    const next = rows.length > 20 ? offset + 20 : null;
    const items = rows.slice(0, 20);
    if (userId) return { items, next };
    return { items: await Promise.all(items.map(async (row) => {
      const context = await this.context(row.userId);
      return { ...row, access: context.access.access, reviewStatus: context.reviews[0]?.status ?? null };
    })), next };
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
      requireCode(await codesFor(tx, actor), p.support);
      const row = await tx.supportTicket.findUnique({ where: { id } });
      if (!row) throw new NotFoundException('Support ticket not found');
      const action = 'support.reply';
      if (await tx.paymentAuditLog.findUnique({ where: { actorId_action_entityId_requestId: {
        actorId: actor, action, entityId: id, requestId: input.requestId,
      } } })) return row;
      if (row.closedAt) throw new ConflictException('Support ticket closed');
      const updated = await tx.supportTicket.update({ where: { id }, data: { response: input.response, closedAt: new Date() } });
      await paymentAudit(tx, actor, action, id, input.requestId);
      return updated;
    }, true);
  }
}

@ApiTags('customer support')
@ApiBearerAuth()
@UseGuards(AuthGuard, PaymentRateLimit)
@Controller('v1/support')
export class SupportController {
  constructor(@Inject(Support) private readonly support: Support) {}

  @Get('context')
  context(@CurrentUser() user: Identity) { return this.support.context(user.id); }

  @Get('tickets')
  @ApiQuery({ name: 'offset', type: Number, required: false })
  list(@CurrentUser() user: Identity, @Query() query: unknown) {
    return this.support.list(user.id, read(pages, query).offset);
  }

  @Post('tickets')
  @BodyContract(ticket)
  create(@CurrentUser() user: Identity, @Body() body: unknown) { return this.support.create(user.id, read(ticket, body)); }
}

@ApiTags('admin support')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionGuard, PaymentRateLimit)
@Requires(p.support)
@Controller('v1/admin/support/tickets')
export class SupportAdminController {
  constructor(@Inject(Support) private readonly support: Support) {}

  @Get()
  @ApiQuery({ name: 'offset', type: Number, required: false })
  list(@Query() query: unknown) { return this.support.list(undefined, read(pages, query).offset); }

  @Post(':id/reply')
  @BodyContract(ticketReply)
  reply(@CurrentUser() user: Identity, @Param('id') ticketId: string, @Body() body: unknown) {
    return this.support.reply(user.id, read(id, ticketId), read(ticketReply, body));
  }
}
