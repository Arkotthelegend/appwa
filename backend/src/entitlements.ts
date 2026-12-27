import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type UserEntitlement } from '@prisma/client';
import type { z } from 'zod';
import { codesFor, requireCode } from './auth';
import { id } from './contracts';
import { Database } from './database';
import { LearningClock } from './learning-clock';
import type { entitlementChange, entitlementExtension } from './payment-contracts';
import { paymentAudit } from './payments';
import { permissions as p } from './permissions';

const DAY = 86_400_000;
const view = { id: true, userId: true, productId: true, sourceSubmissionId: true, name: true, scope: true, scopeKey: true,
  startsAt: true, expiresAt: true, status: true, grantedBy: true, revokedBy: true, revocationReason: true,
  user: { select: { displayName: true, email: true } } } as const;

function state(row: Pick<UserEntitlement, 'status' | 'startsAt' | 'expiresAt'>, now: Date) {
  if (row.status === 'REVOKED') return 'REVOKED';
  if (row.startsAt > now) return 'SCHEDULED';
  return row.expiresAt && row.expiresAt <= now ? 'EXPIRED' : 'ACTIVE';
}

@Injectable()
export class Entitlements {
  constructor(@Inject(Database) private readonly db: Database, @Inject(LearningClock) private readonly clock: LearningClock) {}

  async mine(userId: string) {
    const now = await this.clock.now(this.db);
    const rows = await this.db.userEntitlement.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, select: {
      id: true, name: true, scope: true, scopeKey: true, startsAt: true, expiresAt: true, status: true,
    } });
    const items = rows.map((row) => ({ ...row, status: state(row, now) }));
    const active = items.filter((row) => row.status === 'ACTIVE');
    const subjectIds = [...new Set(active.filter((row) => row.scope === 'SUBJECT').map((row) => row.scopeKey!))];
    const subjects = subjectIds.length ? await this.db.subject.findMany({ where: { id: { in: subjectIds } }, select: { id: true, name: true } }) : [];
    const label = (scope: string, key: string | null) => scope === 'SUBJECT' ? subjects.find((s) => s.id === key)?.name ?? key : key;
    return {
      checkedAt: now, access: active.length ? 'PREMIUM' : 'FREE', hadPremium: items.length > 0,
      active: active.map((row) => ({ ...row, scopeLabel: label(row.scope, row.scopeKey) })), items,
    };
  }

  async list(userId: string | undefined, offset: number, q?: string) {
    const now = await this.clock.now(this.db);
    const trimmed = q?.trim();
    let where: Prisma.UserEntitlementWhereInput = {};
    if (userId) {
      where = { userId };
    } else if (trimmed) {
      const userFilter = [
        { email: { contains: trimmed, mode: 'insensitive' as const } },
        { displayName: { contains: trimmed, mode: 'insensitive' as const } },
        { username: { contains: trimmed, mode: 'insensitive' as const } },
      ];
      where = id.safeParse(trimmed).success
        ? { OR: [{ userId: trimmed }, { user: { is: { OR: userFilter } } }] }
        : { user: { is: { OR: userFilter } } };
    }
    const rows = await this.db.userEntitlement.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: offset, take: 21, select: view });
    return { items: rows.slice(0, 20).map((row) => ({ ...row, status: state(row, now) })), next: rows.length > 20 ? offset + 20 : null };
  }

  async forSubmission(userId: string) {
    const now = await this.clock.now(this.db);
    return this.db.userEntitlement.findMany({ where: { userId, ...activeGrant(now) }, orderBy: { createdAt: 'desc' }, take: 20, select: {
      id: true, name: true, scope: true, scopeKey: true, expiresAt: true,
    } });
  }

  change(actor: string, id: string, action: 'extend' | 'revoke', data: z.infer<typeof entitlementChange | typeof entitlementExtension>) {
    return this.db.serializable(async (tx) => {
      requireCode(await codesFor(tx, actor), action === 'extend' ? p.entitlementExtend : p.entitlementRevoke);
      const auditKey = { actorId: actor, entityId: id, action: 'entitlement.' + action, requestId: data.requestId };
      const row = await tx.userEntitlement.findUnique({ where: { id } });
      if (!row) throw new NotFoundException('Entitlement not found');
      if (await tx.paymentAuditLog.findUnique({ where: { actorId_action_entityId_requestId: auditKey } })) return row;
      if (row.status === 'REVOKED') throw new ConflictException('This entitlement is revoked');
      const now = await this.clock.now(tx);
      const days = 'days' in data ? data.days : undefined;
      if (days && !row.expiresAt) throw new ConflictException('Permanent access has no expiration to extend');
      const expiresAt = days ? new Date(Math.max(now.getTime(), row.expiresAt!.getTime()) + days * DAY) : row.expiresAt;
      const updated = await tx.userEntitlement.update({ where: { id }, data: action === 'revoke' ?
        { status: 'REVOKED', revokedBy: actor, revocationReason: data.reason } : { expiresAt } });
      await paymentAudit(tx, actor, auditKey.action, id, data.requestId, {
        reason: data.reason, previousExpiration: row.expiresAt?.toISOString() ?? null,
        expiration: expiresAt?.toISOString() ?? null,
      });
      return updated;
    }, true);
  }
}

export function activeGrant(now: Date): Prisma.UserEntitlementWhereInput {
  return { status: 'ACTIVE', startsAt: { lte: now }, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] };
}

export const freeChapter = { topic: { chapterNumber: 1 } } as const;

export function freeChapterSql(topic: Prisma.Sql) {
  return Prisma.sql`(${topic}."chapterNumber" IS NOT DISTINCT FROM 1)`;
}

// The same policy is used for catalog queries, stored sessions, and protected images.
export async function readableRevision(tx: Prisma.TransactionClient, userId: string): Promise<Prisma.QuestionRevisionWhereInput> {
  const scopes = await tx.userEntitlement.findMany({ where: { userId, ...activeGrant(new Date()) }, distinct: ['scope', 'scopeKey'],
    select: { scope: true, scopeKey: true } });
  if (scopes.some((row) => row.scope === 'ALL')) return {};
  const keys = (scope: 'SUBJECT' | 'PACK') => scopes.filter((row) => row.scope === scope && row.scopeKey).map((row) => row.scopeKey!);
  const subjects = keys('SUBJECT');
  const packs = keys('PACK');
  return { OR: [freeChapter, ...(subjects.length ? [{ topic: { subjectId: { in: subjects } } }] : []),
    ...(packs.length ? [{ question: { premiumPackCode: { in: packs } } }] : [])] };
}

export function readableSql(userId: string, question: Prisma.Sql, topic: Prisma.Sql) {
  return Prisma.sql`(${freeChapterSql(topic)} OR EXISTS (
    SELECT 1 FROM "UserEntitlement" e WHERE e."userId" = ${userId}::uuid AND e.status = 'ACTIVE'
    AND e."startsAt" <= (statement_timestamp() AT TIME ZONE 'UTC')
    AND (e."expiresAt" IS NULL OR e."expiresAt" > (statement_timestamp() AT TIME ZONE 'UTC'))
    AND (e.scope = 'ALL' OR (e.scope = 'SUBJECT' AND e."scopeKey" = ${topic}."subjectId"::text)
      OR (e.scope = 'PACK' AND e."scopeKey" = ${question}."premiumPackCode"))
  ))`;
}
