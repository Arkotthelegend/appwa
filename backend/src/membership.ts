import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { ENV, type Environment } from './config';
import { Database } from './database';
import { activeGrant } from './entitlements';
import { LearningClock } from './learning-clock';

@Injectable()
export class Membership {
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(ENV) private readonly config: Environment,
    @Inject(LearningClock) private readonly clock: LearningClock,
  ) {}

  get enabled() { return this.config.MEMBERSHIP_POLICY_ENABLED; }

  async status(userId: string, tx: Prisma.TransactionClient = this.db, at?: Date) {
    if (!this.enabled) return { enabled: false, premium: false, remaining: null, resetsAt: null } as const;
    const now = at ?? await this.clock.now(tx);
    const premium = (await this.fullAccessUntil(tx, userId, now)) !== undefined;
    return { enabled: true, premium, remaining: null, resetsAt: null };
  }

  async permitsEverydayAi(userId: string) {
    return !this.enabled || (await this.fullAccessUntil(this.db, userId, await this.clock.now(this.db))) !== undefined;
  }

  reserveOffline() {
    return { enabled: false } as const;
  }

  private async fullAccessUntil(tx: Prisma.TransactionClient, userId: string, now: Date) {
    const grant = await tx.userEntitlement.findFirst({ where: { ...activeGrant(now), userId, scope: 'ALL' },
      orderBy: { expiresAt: { sort: 'desc', nulls: 'first' } }, select: { expiresAt: true } });
    return grant?.expiresAt;
  }

}
