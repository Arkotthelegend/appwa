import { ConflictException, Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { ENV, type Environment } from './config';
import { Database } from './database';
import { activeGrant } from './entitlements';
import { LearningClock } from './learning-clock';
import { OfflineCursors } from './offline-cursors';
import { yangonDay } from './yangon-day';

const dailyLimit = 10;
const dayMs = 86_400_000;
const offlineGraceMs = 30 * dayMs;
const offlineScope = 'offline-question-permit';
const nextReset = (day: Date) => new Date(day.getTime() + dayMs - 390 * 60_000);

@Injectable()
export class Membership {
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(ENV) private readonly config: Environment,
    @Inject(LearningClock) private readonly clock: LearningClock,
    @Inject(OfflineCursors) private readonly cursors: OfflineCursors,
  ) {}

  get enabled() { return this.config.MEMBERSHIP_POLICY_ENABLED; }

  async status(userId: string, tx: Prisma.TransactionClient = this.db, at?: Date) {
    if (!this.enabled) return { enabled: false, premium: false, remaining: null, resetsAt: null } as const;
    const now = at ?? await this.clock.now(tx);
    const day = new Date(yangonDay(now));
    const premium = (await this.fullAccessUntil(tx, userId, now)) !== undefined;
    const usage = premium ? null : await tx.dailyQuestionAllowance.findUnique({ where: { userId_day: { userId, day } }, select: { used: true } });
    return { enabled: true, premium, remaining: premium ? null : dailyLimit - (usage?.used ?? 0), resetsAt: nextReset(day) };
  }

  async charge(tx: Prisma.TransactionClient, userId: string, count: number, at?: Date) {
    if (!this.enabled) return;
    const now = at ?? await this.clock.now(tx);
    if ((await this.fullAccessUntil(tx, userId, now)) !== undefined) return;
    await this.debit(tx, userId, now, count);
  }

  async permitsEverydayAi(userId: string) {
    return !this.enabled || (await this.fullAccessUntil(this.db, userId, await this.clock.now(this.db))) !== undefined;
  }

  async reserveOffline(userId: string, requestId: string) {
    if (!this.enabled) return { enabled: false } as const;
    const response = await this.db.serializable(async (tx) => {
      const now = await this.clock.now(tx);
      const where = { userId_requestId: { userId, requestId } };
      const prior = await tx.offlineQuestionPermit.findUnique({ where });
      if (prior) return { permit: prior, now };
      const accessUntil = await this.fullAccessUntil(tx, userId, now);
      const day = new Date(yangonDay(now));
      const usage = accessUntil === undefined ? await tx.dailyQuestionAllowance.findUnique({ where: { userId_day: { userId, day } } }) : null;
      const remaining = accessUntil === undefined ? dailyLimit - (usage?.used ?? 0) : null;
      if (remaining !== null) await this.debit(tx, userId, now, remaining);
      const expiresAt = accessUntil === undefined ? nextReset(day) : new Date(Math.min(now.getTime() + dayMs, accessUntil?.getTime() ?? Infinity));
      const permit = await tx.offlineQuestionPermit.create({ data: { userId, requestId, issuedAt: now, expiresAt, remaining, allowance: remaining } });
      return { permit, now };
    }, true);
    const { permit, now } = response;
    const issuedAtMs = now.getTime();
    return { enabled: true, remaining: permit.allowance, issuedAtMs,
      validForMs: Math.max(0, permit.expiresAt.getTime() - issuedAtMs),
      token: await this.cursors.sign({ owner: userId, scope: offlineScope, value: requestId }),
    };
  }

  async consumeOffline(tx: Prisma.TransactionClient, userId: string, token: string | undefined, started: number, now: Date, count: number) {
    if (!token) return !this.enabled;
    const signed = await this.cursors.verify(token, userId, offlineScope).catch(() => null);
    if (!signed) return false;
    const permit = await tx.offlineQuestionPermit.findUnique({ where: { userId_requestId: { userId, requestId: signed.value } } });
    if (!permit || started < permit.issuedAt.getTime() || started >= permit.expiresAt.getTime() ||
        started > now.getTime() + 30_000 || now.getTime() - permit.expiresAt.getTime() > offlineGraceMs) return false;
    if (permit.remaining === null) return true;
    const updated = await tx.offlineQuestionPermit.updateMany({
      where: { userId, requestId: permit.requestId, remaining: { gte: count } }, data: { remaining: { decrement: count } },
    });
    return updated.count === 1;
  }

  private async fullAccessUntil(tx: Prisma.TransactionClient, userId: string, now: Date) {
    const grant = await tx.userEntitlement.findFirst({ where: { ...activeGrant(now), userId, scope: 'ALL' },
      orderBy: { expiresAt: { sort: 'desc', nulls: 'first' } }, select: { expiresAt: true } });
    return grant?.expiresAt;
  }

  private async debit(tx: Prisma.TransactionClient, userId: string, now: Date, count: number) {
    if (count > 0 && count <= dailyLimit && await tx.$executeRaw`
      INSERT INTO "DailyQuestionAllowance" ("userId", "day", "used") VALUES (${userId}::uuid, ${yangonDay(now)}::date, ${count})
      ON CONFLICT ("userId", "day") DO UPDATE SET "used" = "DailyQuestionAllowance"."used" + EXCLUDED."used"
      WHERE "DailyQuestionAllowance"."used" + EXCLUDED."used" <= ${dailyLimit}
    `) return;
    throw new ConflictException({ code: 'DAILY_QUESTION_LIMIT', message: 'This request exceeds today’s Free question allowance' });
  }
}
