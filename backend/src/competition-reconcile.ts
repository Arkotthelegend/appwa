import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { audit } from './audit';
import { codesFor, requireCode } from './auth';
import { dayMs, eloDelta, leagueFor, pairKey, pairPlayers, peerOutcome, weekStart, yangonDay } from './competition-rules';
import { liveStates, lockEvent, lockSeason } from './competitions';
import { Database } from './database';
import { LearningClock, LearningSessions } from './learning-sessions';
import { permissions } from './permissions';

const eligible = { status: 'VERIFIED', answeredCount: { gt: 0 } } as const;
const standings = { userId: true, score: true, correctCount: true, id: true, displayName: true } as const;
const prior = (startsAt: Date, days: number) => new Date(startsAt.getTime() - days * dayMs);

@Injectable()
export class CompetitionReconcile {
  private pending: Promise<void> | undefined;
  private skipUntil = 0;

  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(LearningClock) private readonly clock: LearningClock,
    @Inject(LearningSessions) private readonly sessions: LearningSessions,
  ) {}

  next() {
    if (this.clock.now === LearningClock.prototype.now && Date.now() < this.skipUntil) return Promise.resolve();
    this.pending ??= this.findNext().finally(() => { this.pending = undefined; });
    return this.pending;
  }

  private async findNext() {
    const now = await this.clock.now(this.db);
    const next = await this.db.competitionEvent.findFirst({
      where: { status: { in: liveStates }, endsAt: { lte: now } },
      orderBy: [{ endsAt: 'asc' }, { id: 'asc' }], select: { id: true },
    });
    if (!next) {
      this.skipUntil = Date.now() + 5_000;
      return;
    }
    this.skipUntil = 0;
    await this.run(next.id);
  }

  async request(actor: string, eventId: string) {
    this.skipUntil = 0;
    await this.db.$transaction(async (tx) => {
      requireCode(await codesFor(tx, actor), permissions.competition);
      await lockEvent(tx, eventId);
      await audit(tx, actor, 'COMPETITION_RECONCILE_REQUEST', 'competition', eventId);
    });
    await this.run(eventId);
    return this.db.competitionEvent.findUniqueOrThrow({
      where: { id: eventId }, select: { id: true, status: true, pairedAt: true, finalizedAt: true },
    });
  }

  async run(eventId: string) {
    const event = await this.db.competitionEvent.findUnique({
      where: { id: eventId }, select: { id: true, seasonId: true, endsAt: true, status: true },
    });
    if (!event) throw new NotFoundException('Competition not found');
    if (!liveStates.includes(event.status) || event.endsAt > await this.clock.now(this.db)) return;

    await this.db.competitionEvent.updateMany({
      where: { id: eventId, status: { in: ['SCHEDULED', 'ACTIVE'] } }, data: { status: 'FINALIZING' },
    });
    const unfinished = await this.db.competitionEntry.findMany({
      where: { eventId, status: 'IN_PROGRESS' }, take: 16, orderBy: { id: 'asc' },
      select: { userId: true, examSessionId: true },
    });
    for (const entry of unfinished) await this.sessions.state(entry.userId, entry.examSessionId, 'EXAM');
    const ready = await this.db.$transaction(async (tx) => {
      await lockSeason(tx, event.seasonId);
      await lockEvent(tx, eventId);
      const current = await tx.competitionEvent.findUniqueOrThrow({ where: { id: eventId }, include: { season: true } });
      if (current.status !== 'FINALIZING') return false;
      if (current.pairedAt) return true;
      if (await tx.competitionEntry.count({ where: { eventId, status: 'IN_PROGRESS' } })) return false;
      if (await tx.competitionEvent.count({ where: {
        seasonId: event.seasonId, endsAt: { lt: current.endsAt }, status: { in: liveStates },
      } })) return false;
      const entries = await tx.competitionEntry.findMany({ where: { eventId, ...eligible }, select: standings });
      const existing = await tx.userRating.findMany({
        where: { seasonId: event.seasonId, userId: { in: entries.map((entry) => entry.userId) } },
        select: { userId: true, rating: true },
      });
      const ratings = new Map(existing.map((row) => [row.userId, row.rating]));
      const matches = await tx.ratedMatch.findMany({
        where: { event: { seasonId: event.seasonId, startsAt: { gte: prior(current.startsAt, 7), lt: current.startsAt } } },
        select: { playerAId: true, playerBId: true },
      });
      const pairs = pairPlayers(entries.map((entry) => ({
        ...entry, score: entry.score!, correctCount: entry.correctCount!, rating: ratings.get(entry.userId) ?? current.season.initialRating,
      })), new Set(matches.map((match) => pairKey(match.playerAId, match.playerBId))));
      if (pairs.length) {
        await tx.ratedMatch.createMany({ data: pairs.map(({ a, b }, position) => ({
          eventId, playerAId: a.userId, playerBId: b.userId, result: peerOutcome(a, b), position,
        })) });
        const repeated = pairs.filter((pair) => pair.repeated).flatMap(({ a, b }) => [a.id, b.id]);
        if (repeated.length) await tx.competitionSignal.createMany({
          data: repeated.map((entryId) => ({ entryId, kind: 'REPEAT_OPPONENT' })), skipDuplicates: true,
        });
      }
      await tx.competitionEvent.update({ where: { id: eventId }, data: { pairedAt: await this.clock.now(tx) } });
      return true;
    }, { timeout: 15_000 });
    if (ready) {
      await this.apply(eventId, event.seasonId);
      await this.archiveEventWeek(event.endsAt);
    }
  }

  private async apply(eventId: string, seasonId: string) {
    await this.db.$transaction(async (tx) => {
      await lockSeason(tx, seasonId);
      await lockEvent(tx, eventId);
      const event = await tx.competitionEvent.findUniqueOrThrow({ where: { id: eventId }, include: { season: true } });
      if (event.status !== 'FINALIZING' || !event.pairedAt) return;
      const now = await this.clock.now(tx);
      const { initialRating, kFactor, rulesVersion, leagues } = event.season;
      const cutoffs = leagues as number[];
      const entries = await tx.competitionEntry.findMany({ where: { eventId, ...eligible }, select: standings });
      const userIds = entries.map((entry) => entry.userId);
      const names = new Map(entries.map((entry) => [entry.userId, entry.displayName]));
      const ratings = await tx.userRating.findMany({ where: { seasonId, userId: { in: userIds } } });
      const before = new Map(ratings.map((rating) => [rating.userId, rating.rating]));
      const matches = await tx.ratedMatch.findMany({ where: { eventId, processedAt: null }, orderBy: { position: 'asc' } });
      const wins = new Set<string>();
      const changes = matches.flatMap((match) => {
        const a = before.get(match.playerAId) ?? initialRating;
        const b = before.get(match.playerBId) ?? initialRating;
        const delta = eloDelta(a, b, match.result, kFactor);
        if (match.result) wins.add(match.result > 0 ? match.playerAId : match.playerBId);
        return [
          { userId: match.playerAId, ratingBefore: a, ratingAfter: a + delta, delta },
          { userId: match.playerBId, ratingBefore: b, ratingAfter: b - delta, delta: -delta },
        ].map((change) => ({ ...change, matchId: match.id, calculationVersion: rulesVersion, createdAt: now }));
      });
      if (changes.length) {
        const values = changes.map((change) => Prisma.sql`
          (${seasonId}::uuid, ${change.userId}::uuid, ${names.get(change.userId)!}, ${change.ratingAfter}, 1, ${now.toISOString()}::timestamp)
        `);
        await tx.$executeRaw`
          INSERT INTO "UserRating" ("seasonId", "userId", "displayName", rating, "ratedMatches", "updatedAt")
          VALUES ${Prisma.join(values)}
          ON CONFLICT ("seasonId", "userId") DO UPDATE SET rating = excluded.rating,
            "displayName" = excluded."displayName", "ratedMatches" = "UserRating"."ratedMatches" + 1, "updatedAt" = excluded."updatedAt"
        `;
        await tx.ratingEvent.createMany({ data: changes });
        await tx.ratedMatch.updateMany({ where: { eventId, processedAt: null }, data: { processedAt: now } });
      }
      await tx.competitionEvent.update({ where: { id: eventId }, data: { status: 'FINALIZED', finalizedAt: now } });

      if (userIds.length) {
        const scope = { ...eligible, userId: { in: userIds } };
        const totals = await tx.competitionEntry.groupBy({
          by: ['userId'], where: { ...scope, event: { seasonId, status: 'FINALIZED' } }, _count: { _all: true },
        });
        const streaks = await tx.competitionEntry.groupBy({
          by: ['userId'], where: { ...scope, event: { status: 'FINALIZED', startsAt: { gte: prior(event.startsAt, 6), lte: event.startsAt } } },
          _count: { _all: true },
        });
        const streak = new Set(streaks.filter((row) => row._count._all === 7).map((row) => row.userId));
        const after = new Map(changes.map((row) => [row.userId, row.ratingAfter]));
        await tx.competitionAchievement.createMany({
          data: totals.flatMap(({ userId, _count }) => {
            const codes = ['FIRST_COMPETITION'];
            if (_count._all >= 3) codes.push('THREE_COMPETITIONS');
            if (streak.has(userId)) codes.push('SEVEN_DAY_STREAK');
            if (wins.has(userId)) codes.push('FIRST_WIN');
            const tier = leagueFor(after.get(userId) ?? before.get(userId) ?? initialRating, cutoffs).tier;
            if (tier >= 3) codes.push('GOLD');
            if (tier >= 5) codes.push('DIAMOND');
            if (tier >= 6) codes.push('MASTER');
            return codes.map((code) => ({ userId, seasonId, code, awardedAt: now }));
          }), skipDuplicates: true,
        });
      }
    }, { timeout: 20_000 });
  }

  async archiveWeek(startsAt: Date, now: Date) {
    const endsAt = new Date(startsAt.getTime() + 7 * dayMs);
    if (endsAt > now) return startsAt > now ? 'SCHEDULED' : 'ACTIVE';
    if (await this.db.competitionWeek.findUnique({ where: { startsAt }, select: { startsAt: true } })) return 'FINALIZED';
    const events = await this.db.competitionEvent.findMany({
      where: { startsAt: { gte: startsAt, lt: endsAt }, status: { notIn: ['DRAFT', 'CANCELLED'] } },
      select: { status: true },
    });
    if (!events.length) return 'UNAVAILABLE';
    if (events.some((event) => liveStates.includes(event.status))) return 'FINALIZING';
    await this.db.competitionWeek.createMany({ data: { startsAt, endsAt, finalizedAt: now }, skipDuplicates: true });
    return 'FINALIZED';
  }

  async archiveEventWeek(endsAt: Date) {
    return this.archiveWeek(weekStart(yangonDay(prior(endsAt, 1))), await this.clock.now(this.db));
  }
}
