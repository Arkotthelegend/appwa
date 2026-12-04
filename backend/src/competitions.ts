import { ConflictException, ForbiddenException, GoneException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { CompetitionStatus, Prisma } from '@prisma/client';
import type { Identity } from './auth';
import { Database } from './database';
import { LearningClock, LearningSessions } from './learning-sessions';
import { scoringRules } from './competition-rules';
import { Membership } from './membership';

export const liveStates: CompetitionStatus[] = ['SCHEDULED', 'ACTIVE', 'FINALIZING'];
export const visibleEvent = {
  id: true, seasonId: true, title: true, subject: { select: { id: true, name: true } },
  startsAt: true, endsAt: true, entryEndsAt: true, durationSeconds: true, status: true, capacity: true,
  format: true,
  minimumCompletedPractice: true, scoring: true, finalizedAt: true, _count: { select: { questions: true, entries: true } },
} satisfies Prisma.CompetitionEventSelect;
type VisibleEvent = Prisma.CompetitionEventGetPayload<{ select: typeof visibleEvent }>;

export function eventView(event: VisibleEvent, now: Date) {
  const { _count, ...fields } = event;
  let status = event.status;
  if (liveStates.includes(status) && event.endsAt <= now) status = 'FINALIZING';
  else if (status === 'SCHEDULED' && event.startsAt <= now) status = 'ACTIVE';
  const registrationClosesAt = event.format === 'SCHEDULED_WINDOW' ? (event.entryEndsAt ?? event.endsAt)
    : new Date(event.endsAt.getTime() - event.durationSeconds * 1000);
  return { ...fields, status, questionCount: _count.questions, participants: _count.entries, registrationClosesAt, serverNow: now,
    canEnter: status === 'ACTIVE' && (event.format === 'SCHEDULED_WINDOW' ? now < registrationClosesAt : now <= registrationClosesAt) &&
      _count.entries < event.capacity };
}

export async function lockEvent(tx: Prisma.TransactionClient, id: string) {
  const [row] = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "CompetitionEvent" WHERE id = ${id}::uuid FOR UPDATE`;
  if (!row) throw new NotFoundException('Competition not found');
}

export async function lockSeason(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT id FROM "CompetitionSeason" WHERE id = ${id}::uuid FOR UPDATE`;
}

export const dailyOrder = Prisma.sql`score DESC, "correctCount" DESC, "durationMs", "userId"`;

@Injectable()
export class Competitions {
  private readonly entryQueues = new Map<string, Promise<unknown>>();

  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(LearningClock) private readonly clock: LearningClock,
    @Inject(LearningSessions) private readonly sessions: LearningSessions,
    @Inject(Membership) private readonly membership: Membership,
  ) {}

  async list(offset: number) {
    const now = await this.clock.now(this.db);
    const rows = await this.db.competitionEvent.findMany({
      where: { status: { not: 'DRAFT' } }, orderBy: [{ startsAt: 'desc' }, { id: 'asc' }], skip: offset, take: 21, select: visibleEvent,
    });
    return { items: rows.slice(0, 20).map((row) => eventView(row, now)), next: rows.length > 20 ? offset + 20 : null, serverNow: now };
  }

  async featured(upcoming: boolean) {
    const now = await this.clock.now(this.db);
    const event = await this.db.competitionEvent.findFirst({
      where: upcoming ? { status: 'SCHEDULED', startsAt: { gt: now } } : {
        status: { in: ['SCHEDULED', 'ACTIVE'] }, startsAt: { lte: now }, endsAt: { gt: now },
      },
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }], select: visibleEvent,
    });
    return { event: event ? eventView(event, now) : null, serverNow: now };
  }

  async detail(id: string, viewerId?: string) {
    const event = await this.db.competitionEvent.findFirst({ where: { id, status: { not: 'DRAFT' } }, select: visibleEvent });
    if (!event) throw new NotFoundException('Competition not found');
    const view = eventView(event, await this.clock.now(this.db));
    if (!viewerId) return view;
    const viewerEntry = await this.db.competitionEntry.findUnique({ where: { eventId_userId: { eventId: id, userId: viewerId } },
      select: { status: true, score: true, correctCount: true, answeredCount: true, durationMs: true } });
    return { ...view, viewerEntry };
  }

  async enter(user: Identity, id: string) {
    await this.sessions.expire(user.id);
    const reference = await this.db.competitionEvent.findUnique({ where: { id }, select: { format: true, status: true } });
    if (!reference || reference.status === 'DRAFT') throw new NotFoundException('Competition not found');
    const scheduled = reference.format === 'SCHEDULED_WINDOW';
    const admit = async (tx: Prisma.TransactionClient) => {
      if (scheduled) {
        // Serialize capacity checks without blocking the shared event lock used by answer saves.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${'competition-entry:' + id}, 0))`;
        await tx.$queryRaw`SELECT id FROM "CompetitionEvent" WHERE id = ${id}::uuid FOR SHARE`;
      } else await lockEvent(tx, id);
      const event = await tx.competitionEvent.findUniqueOrThrow({
        where: { id }, include: { questions: { orderBy: { position: 'asc' }, select: { revisionId: true, position: true } } },
      });
      if (event.status === 'DRAFT') throw new NotFoundException('Competition not found');
      if (event.status === 'CANCELLED') throw new GoneException('Competition was cancelled');
      const existing = await tx.competitionEntry.findUnique({ where: { eventId_userId: { eventId: id, userId: user.id } } });
      if (existing) {
        await tx.competitionSignal.createMany({ data: { entryId: existing.id, kind: 'ENTRY_REPLAY' }, skipDuplicates: true });
        return existing.examSessionId;
      }
      const now = await this.clock.now(tx);
      if (event.endsAt <= now || event.status === 'FINALIZING' || event.status === 'FINALIZED') {
        throw new GoneException('Competition has closed');
      }
      if (event.startsAt > now) throw new ConflictException('Competition has not opened');
      if (scheduled && event.entryEndsAt && now >= event.entryEndsAt) {
        throw new GoneException('Entry window for this competition has closed');
      }
      const deadline = new Date(Math.min(event.endsAt.getTime(), now.getTime() + event.durationSeconds * 1000));
      if (!scheduled && deadline.getTime() - now.getTime() < event.durationSeconds * 1000) {
        throw new GoneException('Registration closed to allow the full exam duration');
      }
      if (await tx.competitionEntry.count({ where: { eventId: id } }) >= event.capacity) {
        throw new ConflictException('The competition is full');
      }
      if (event.minimumCompletedPractice > 0 && await tx.practiceSession.count({
        where: { userId: user.id, mode: 'PRACTICE', source: 'ONLINE', completedAt: { not: null },
          items: { some: { answer: { isNot: null } } } },
      }) < event.minimumCompletedPractice) throw new ForbiddenException('Complete the required online practice sessions');
      if (await tx.practiceSession.findFirst({
        where: { userId: user.id, mode: 'EXAM', completedAt: null }, select: { id: true },
      })) throw new ConflictException('Finish the other active exam first');
      if (!event.questions.length) throw new ConflictException('Competition question set unavailable');
      if (event.format === 'DAILY') await this.membership.charge(tx, user.id, event.questions.length, now);
      const session = await tx.practiceSession.create({ data: {
        userId: user.id, subjectId: event.subjectId, competitionEventId: id, mode: 'EXAM',
        createdAt: now, durationSeconds: event.durationSeconds, deadline, items: { create: event.questions },
      }, select: { id: true } });
      await tx.competitionEntry.create({ data: {
        eventId: id, userId: user.id, examSessionId: session.id, displayName: user.displayName ?? 'Learner ' + user.id.slice(0, 8),
      } });
      if (!scheduled && event.status === 'SCHEDULED') await tx.competitionEvent.update({ where: { id }, data: { status: 'ACTIVE' } });
      return session.id;
    };
    const examId = scheduled
      ? await this.serializeEntry(id, () =>
          this.db.$transaction(admit, { isolationLevel: 'ReadCommitted', maxWait: 15_000, timeout: 15_000 }))
      : await this.db.serializable(admit, true);
    return this.sessions.state(user.id, examId, 'EXAM');
  }

  private serializeEntry<T>(eventId: string, work: () => Promise<T>): Promise<T> {
    const previous = this.entryQueues.get(eventId) ?? Promise.resolve();
    const run = previous.then(work, work);
    const tail = run.catch(() => undefined);
    this.entryQueues.set(eventId, tail);
    return run.finally(() => {
      if (this.entryQueues.get(eventId) === tail) this.entryQueues.delete(eventId);
    });
  }

  async submit(owner: string, id: string) {
    const entry = await this.entry(owner, id);
    if (entry.status === 'INVALIDATED') throw new GoneException('Entry was invalidated');
    await this.sessions.submitExam(owner, entry.examSessionId);
    return this.result(owner, id);
  }

  async myEntry(owner: string, id: string) {
    if (!await this.db.competitionEvent.findFirst({ where: { id, status: { not: 'DRAFT' } }, select: { id: true } })) {
      throw new NotFoundException('Competition not found');
    }
    const entry = await this.db.competitionEntry.findUnique({ where: { eventId_userId: { eventId: id, userId: owner } } });
    return { entry };
  }

  async result(owner: string, id: string) {
    const entry = await this.entry(owner, id);
    if (entry.status !== 'INVALIDATED') await this.sessions.state(owner, entry.examSessionId, 'EXAM');
    const [updated, event, change] = await Promise.all([
      this.entry(owner, id),
      this.detail(id),
      this.db.ratingEvent.findFirst({ where: { userId: owner, match: { eventId: id } },
        select: { ratingBefore: true, ratingAfter: true, delta: true, matchId: true } }),
    ]);
    const ranks = updated.status === 'VERIFIED' ? await this.db.$queryRaw<{ rank: number }[]>`
      SELECT rank FROM (
        SELECT "userId", (row_number() OVER (ORDER BY ${dailyOrder}))::int AS rank
        FROM "CompetitionEntry" WHERE "eventId" = ${id}::uuid AND status = 'VERIFIED'
      ) ranked WHERE "userId" = ${owner}::uuid
    ` : [];
    return { entry: updated, event, rank: ranks[0]?.rank ?? null, ratingChange: change,
      ratingStatus: change ? 'RATED' : updated.status === 'INVALIDATED' || event.status === 'FINALIZED' ? 'UNRATED' : 'PENDING',
      scoring: scoringRules.parse(event.scoring),
    };
  }

  private async entry(owner: string, eventId: string) {
    const entry = await this.db.competitionEntry.findUnique({ where: { eventId_userId: { eventId, userId: owner } } });
    if (!entry) throw new NotFoundException('Competition entry not found');
    return entry;
  }
}
