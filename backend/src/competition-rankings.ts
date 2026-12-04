import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type CompetitionSeason } from '@prisma/client';
import { dayMs, leagueFor, leagueTable, midnight, weekStart, yangonDay, type RankingQuery } from './competition-rules';
import { CompetitionReconcile } from './competition-reconcile';
import { dailyOrder, eventView, visibleEvent } from './competitions';
import { Database } from './database';
import { LearningClock } from './learning-sessions';

type RankingType = 'daily' | 'weekly' | 'elo';
type Rank = { userId: string; displayName: string; rank: number; points: number; participation: number; rating: number | null };
type RankedPageRow = Rank & { start: number; total: number };
const eloOrder = Prisma.sql`rating DESC, "ratedMatches" DESC, "userId"`;

@Injectable()
export class CompetitionRankings {
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(LearningClock) private readonly clock: LearningClock,
    @Inject(CompetitionReconcile) private readonly reconcile: CompetitionReconcile,
  ) {}

  async board(owner: string, type: RankingType, query: RankingQuery, includePhotos = false) {
    await this.reconcile.next();
    const now = await this.clock.now(this.db);
    const scope = await this.scope(type, query, now);
    const { limit, near, offset } = query;
    const rows = scope.season ? await this.eloRows(owner, scope.season.id, query) : await this.db.$queryRaw<RankedPageRow[]>`
      WITH ranked AS (${scope.sql}), bounds AS (
        SELECT CASE WHEN ${near === 'true'} THEN greatest(0, coalesce((
          SELECT rank FROM ranked WHERE "userId" = ${owner}::uuid
        ), 1) - ${Math.floor(limit / 2) + 1}::int) ELSE ${offset}::int END AS start
      )
      SELECT ranked.*, bounds.start, (SELECT count(*)::int FROM ranked) AS total
      FROM ranked CROSS JOIN bounds
      WHERE (rank > bounds.start AND rank <= bounds.start + ${limit}) OR "userId" = ${owner}::uuid
      ORDER BY rank
    `;
    const start = rows[0]?.start ?? offset;
    const total = rows[0]?.total ?? 0;
    const cutoffs = scope.season?.leagues as number[] | undefined;
    const page = rows.filter(({ rank }) => rank > start && rank <= start + limit);
    const me = rows.find((row) => row.userId === owner);
    const photos = new Map<string, string>();
    if (includePhotos && (page.length || me)) {
      const shared = await this.db.profilePhoto.findMany({
        where: { userId: { in: [...page.map(({ userId }) => userId), ...(me ? [me.userId] : [])] }, rankingThumbnail: { not: null } },
        select: { userId: true, rankingThumbnail: true },
      });
      for (const { userId, rankingThumbnail } of shared) {
        if (rankingThumbnail) photos.set(userId, Buffer.from(rankingThumbnail).toString('base64'));
      }
    }
    const present = ({ userId, displayName, rank, points, participation, rating }: Rank) => ({
      displayName, rank, points, participation, rating, isMe: userId === owner,
      league: rating === null || !cutoffs ? null : leagueFor(rating, cutoffs).name,
      photoThumbnail: photos.get(userId),
    });
    return {
      type, title: scope.title, status: scope.status, startsAt: scope.startsAt, endsAt: scope.endsAt,
      rows: page.map(present),
      me: me ? present(me) : null,
      next: start + limit < total && start + limit <= 5000 ? start + limit : null,
      previous: start > 0 ? Math.min(5000, Math.max(0, start - limit)) : null,
      serverNow: now,
    };
  }

  private eloRows(owner: string, seasonId: string, { limit, offset, near }: RankingQuery) {
    return this.db.$queryRaw<RankedPageRow[]>`
      WITH mine AS (
        SELECT "userId", "displayName", rating, "ratedMatches" FROM "UserRating"
        WHERE "seasonId" = ${seasonId}::uuid AND "userId" = ${owner}::uuid
      ), my_rank AS (
        SELECT mine.*, (1 + (
          SELECT count(*) FROM "UserRating" better WHERE better."seasonId" = ${seasonId}::uuid AND (
            better.rating > mine.rating OR
            (better.rating = mine.rating AND better."ratedMatches" > mine."ratedMatches") OR
            (better.rating = mine.rating AND better."ratedMatches" = mine."ratedMatches" AND better."userId" < mine."userId")
          )
        ))::int AS rank FROM mine
      ), bounds AS (
        SELECT CASE WHEN ${near === 'true'} THEN greatest(0, coalesce((SELECT rank FROM my_rank), 1)
          - ${Math.floor(limit / 2) + 1}::int) ELSE ${offset}::int END AS start
      ), page AS (
        SELECT "userId", "displayName", rating, "ratedMatches" FROM "UserRating" WHERE "seasonId" = ${seasonId}::uuid
        ORDER BY ${eloOrder} OFFSET (SELECT start FROM bounds) LIMIT ${limit + 1}
      ), visible AS (
        SELECT page.*, (row_number() OVER (ORDER BY ${eloOrder}) + bounds.start)::int AS rank, bounds.start FROM page CROSS JOIN bounds
        UNION
        SELECT my_rank.*, bounds.start AS rank_offset FROM my_rank CROSS JOIN bounds
      )
      SELECT "userId", "displayName", rating, rating AS points, "ratedMatches" AS participation, rank, start,
        (start + (SELECT count(*) FROM page))::int AS total
      FROM visible ORDER BY rank
    `;
  }

  private async scope(type: RankingType, query: RankingQuery, now: Date) {
    const empty = Prisma.sql`SELECT null::uuid AS "userId", null::text AS "displayName", 0::int AS rank,
      0::int AS points, 0::int AS participation, null::int AS rating WHERE false`;
    if (type === 'daily') {
      const day = midnight(query.day ?? yangonDay(now));
      const event = await this.db.competitionEvent.findFirst({
        where: query.eventId ? { id: query.eventId, status: { not: 'DRAFT' } } :
          { startsAt: { gte: day, lt: new Date(day.getTime() + dayMs) }, status: { notIn: ['DRAFT', 'CANCELLED'] } },
        orderBy: [{ format: 'asc' }, { startsAt: 'desc' }, { id: 'desc' }],
        select: visibleEvent,
      });
      if (query.eventId && !event) throw new NotFoundException('Competition not found');
      if (!event || event.status === 'CANCELLED') return {
        title: event?.title ?? 'Daily competition', status: event?.status ?? 'UNAVAILABLE',
        startsAt: day, endsAt: new Date(day.getTime() + dayMs), sql: empty, season: null,
      };
      return {
        title: event.title, status: eventView(event, now).status, startsAt: event.startsAt, endsAt: event.endsAt,
        season: null,
        sql: Prisma.sql`SELECT "userId", "displayName", (row_number() OVER (ORDER BY ${dailyOrder}))::int AS rank,
          score AS points, 1 AS participation, null::int AS rating
          FROM "CompetitionEntry" WHERE "eventId" = ${event.id}::uuid AND status = 'VERIFIED'`,
      };
    }
    if (type === 'weekly') {
      const startsAt = weekStart(query.day ?? yangonDay(now));
      const endsAt = new Date(startsAt.getTime() + 7 * dayMs);
      const status = await this.reconcile.archiveWeek(startsAt, now);
      return {
        title: 'Weekly competition', status,
        startsAt, endsAt, season: null,
        sql: Prisma.sql`
          SELECT "userId", "displayName", (row_number() OVER (ORDER BY points DESC, participation DESC, "userId"))::int AS rank,
            points, participation, null::int AS rating
          FROM (
            SELECT entry."userId", (array_agg(entry."displayName" ORDER BY event."startsAt" DESC))[1] AS "displayName",
              sum(entry.score)::int AS points, count(*)::int AS participation
            FROM "CompetitionEntry" entry JOIN "CompetitionEvent" event ON event.id = entry."eventId"
            WHERE event."startsAt" >= ${startsAt.toISOString()}::timestamp AND event."startsAt" < ${endsAt.toISOString()}::timestamp
              AND event.status NOT IN ('DRAFT', 'CANCELLED') AND entry.status = 'VERIFIED' AND entry."answeredCount" > 0
            GROUP BY entry."userId"
          ) totals`,
      };
    }
    const season = await this.season(query.seasonId, now);
    return {
      title: season?.name ?? 'Elo', status: !season ? 'UNAVAILABLE' : season.endsAt > now ? 'ACTIVE' : 'CLOSED',
      startsAt: season?.startsAt ?? null, endsAt: season?.endsAt ?? null, season,
      sql: empty,
    };
  }

  async profile(owner: string, seasonId?: string) {
    await this.reconcile.next();
    const season = await this.season(seasonId, await this.clock.now(this.db));
    if (!season) return { season: null, rating: null, ratedMatches: 0, league: null, recent: [], achievements: [] };
    const [rating, recent, achievements] = await Promise.all([
      this.db.userRating.findUnique({ where: { seasonId_userId: { seasonId: season.id, userId: owner } } }),
      this.ratingHistory(owner, 0, season.id, 5),
      this.db.competitionAchievement.findMany({
        where: { seasonId: season.id, userId: owner }, orderBy: [{ awardedAt: 'desc' }, { code: 'asc' }],
        select: { code: true, awardedAt: true },
      }),
    ]);
    const value = rating?.rating ?? season.initialRating;
    return {
      season: { id: season.id, name: season.name, startsAt: season.startsAt, endsAt: season.endsAt },
      rating: value, ratedMatches: rating?.ratedMatches ?? 0, league: leagueFor(value, season.leagues as number[]),
      recent: recent.items, achievements,
    };
  }

  async leagues(seasonId?: string) {
    const season = await this.season(seasonId, await this.clock.now(this.db));
    return { seasonId: season?.id ?? null, leagues: leagueTable((season?.leagues as number[] | undefined) ?? [900, 1100, 1300, 1500, 1700]) };
  }

  async seasons(offset: number) {
    const now = await this.clock.now(this.db);
    const rows = await this.db.competitionSeason.findMany({
      where: { startsAt: { lte: now } }, orderBy: { startsAt: 'desc' }, skip: offset, take: 21,
      select: { id: true, name: true, startsAt: true, endsAt: true },
    });
    return { items: rows.slice(0, 20), next: rows.length > 20 ? offset + 20 : null };
  }

  async ratingHistory(owner: string, offset: number, seasonId?: string, limit = 20) {
    const rows = await this.db.ratingEvent.findMany({
      where: { userId: owner, match: { event: { seasonId } } }, skip: offset, take: limit + 1,
      orderBy: [{ createdAt: 'desc' }, { matchId: 'asc' }],
      select: { matchId: true, ratingBefore: true, ratingAfter: true, delta: true, calculationVersion: true, createdAt: true,
        match: { select: { playerAId: true, playerBId: true, result: true, event: { select: { id: true, title: true, seasonId: true } } } } },
    });
    return {
      items: rows.slice(0, limit).map(({ match, ...change }) => ({
        ...change, event: match.event, outcome: match.playerAId === owner ? match.result : -match.result,
      })), next: rows.length > limit ? offset + limit : null,
    };
  }

  async competitionHistory(owner: string, offset: number, seasonId?: string) {
    const rows = await this.db.competitionEntry.findMany({
      where: { userId: owner, event: { seasonId } }, skip: offset, take: 21,
      orderBy: [{ event: { startsAt: 'desc' } }, { id: 'asc' }],
      select: { status: true, score: true, correctCount: true, answeredCount: true, verifiedAt: true,
        event: { select: { id: true, title: true, startsAt: true, status: true } } },
    });
    return { items: rows.slice(0, 20), next: rows.length > 20 ? offset + 20 : null };
  }

  private async season(seasonId: string | undefined, now: Date): Promise<CompetitionSeason | null> {
    if (!seasonId) return this.db.competitionSeason.findFirst({ where: { startsAt: { lte: now } }, orderBy: { startsAt: 'desc' } });
    const season = await this.db.competitionSeason.findUnique({ where: { id: seasonId } });
    if (!season) throw new NotFoundException('Rating season not found');
    return season;
  }
}
