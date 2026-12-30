import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { audit } from './audit';
import { codesFor, requireCode } from './auth';
import { dayMs, midnight, seasonInput, weekStart, yangonDay, type EventInput } from './competition-rules';
import { liveStates, lockEvent, lockSeason } from './competitions';
import { Database } from './database';
import { LearningClock } from './learning-sessions';
import { permissions as p } from './permissions';

const entity = 'competition';
const approved = (subjectId: string): Prisma.QuestionRevisionWhereInput => ({
  status: 'PUBLISHED', approvedAt: { not: null }, reviewerId: { not: null },
  type: 'SINGLE_CHOICE', NOT: { tags: { has: 'fill-blank' } },
  topic: { subjectId }, question: { rankedOnly: true },
});

@Injectable()
export class CompetitionAdmin {
  constructor(@Inject(Database) private readonly db: Database, @Inject(LearningClock) private readonly clock: LearningClock) {}

  seasons() {
    return this.db.competitionSeason.findMany({ orderBy: { startsAt: 'desc' }, take: 100 });
  }

  async season(actor: string, { startDay, endDayExclusive, ...rules }: z.infer<typeof seasonInput>) {
    const startsAt = midnight(startDay);
    const endsAt = midnight(endDayExclusive);
    try {
      return await this.db.serializable(async (tx) => {
        requireCode(await codesFor(tx, actor), p.competition);
        if (await tx.competitionSeason.count({ where: { startsAt: { lt: endsAt }, endsAt: { gt: startsAt } } })) {
          throw new ConflictException('Rating seasons cannot overlap');
        }
        const season = await tx.competitionSeason.create({ data: { ...rules, startsAt, endsAt } });
        await audit(tx, actor, 'COMPETITION_SEASON_CREATE', 'competition-season', season.id, { startDay, endDayExclusive });
        return season;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2004') {
        throw new ConflictException('Rating seasons cannot overlap');
      }
      throw error;
    }
  }

  list(offset: number) {
    return this.db.competitionEvent.findMany({
      orderBy: [{ startsAt: 'desc' }, { id: 'asc' }], skip: offset, take: 20,
      include: { subject: { select: { name: true } }, _count: { select: { entries: true, questions: true, matches: true } } },
    });
  }

  candidates(subjectId: string, offset: number, q?: string, topicId?: string) {
    const term = q?.replace(/[\\%_]/g, '\\$&');
    return this.db.questionRevision.findMany({
      where: { ...approved(subjectId), ...(topicId && { topicId }),
        ...(term && { prompt: { contains: term, mode: 'insensitive' } }) },
      orderBy: { id: 'asc' }, skip: offset, take: 50,
      select: { id: true, questionId: true, prompt: true, type: true },
    });
  }

  async detail(id: string) {
    const event = await this.db.competitionEvent.findUnique({
      where: { id }, include: { questions: {
        orderBy: { position: 'asc' }, include: { revision: { select: { id: true, prompt: true, type: true, topicId: true } } },
      } },
    });
    if (!event) throw new NotFoundException('Competition not found');
    return event;
  }

  async save(actor: string, input: EventInput, id?: string) {
    const { day, durationMinutes, revisionIds, window, dailyStart, ...rules } = input;
    const startsAt = new Date(day + 'T' + (window?.opens ?? dailyStart ?? '00:00') + ':00+06:30');
    const endsAt = window ? new Date(day + 'T' + window.closes + ':00+06:30') : new Date(midnight(day).getTime() + dayMs);
    const entryEndsAt = window?.entryCloses ? new Date(day + 'T' + window.entryCloses + ':00+06:30') : null;
    return this.db.serializable(async (tx) => {
      requireCode(await codesFor(tx, actor), p.competition);
      if (id) {
        await lockEvent(tx, id);
        const existing = await tx.competitionEvent.findUniqueOrThrow({ where: { id }, select: { status: true } });
        if (existing.status !== 'DRAFT') throw new ConflictException('Only drafts can be edited');
      }
      const season = await tx.competitionSeason.findUnique({ where: { id: rules.seasonId } });
      if (!season || startsAt < season.startsAt || endsAt > season.endsAt) {
        throw new ConflictException('The event window must be within its rating season');
      }
      await this.checkQuestions(tx, rules.subjectId, revisionIds);
      const fields = { ...rules, startsAt, endsAt, entryEndsAt, durationSeconds: durationMinutes * 60,
        format: window ? 'SCHEDULED_WINDOW' as const : 'DAILY' as const,
        checksum: createHash('sha256').update(revisionIds.join('\n')).digest('hex') };
      const questions = revisionIds.map((revisionId, index) => ({ revisionId, position: index }));
      if (id) await tx.competitionQuestion.deleteMany({ where: { eventId: id } });
      const event = id
        ? await tx.competitionEvent.update({ where: { id }, data: { ...fields, questions: { create: questions } } })
        : await tx.competitionEvent.create({ data: { ...fields, questions: { create: questions } } });
      await audit(tx, actor, id ? 'COMPETITION_EDIT' : 'COMPETITION_CREATE', entity, event.id,
        { checksum: fields.checksum, day, questionCount: questions.length });
      return event;
    });
  }

  publish(actor: string, id: string) {
    return this.db.serializable(async (tx) => {
      requireCode(await codesFor(tx, actor), p.competition);
      const reference = await tx.competitionEvent.findUnique({ where: { id }, select: { seasonId: true } });
      if (!reference) throw new NotFoundException('Competition not found');
      await lockSeason(tx, reference.seasonId);
      await lockEvent(tx, id);
      const event = await tx.competitionEvent.findUniqueOrThrow({ where: { id }, include: { questions: true } });
      const now = await this.clock.now(tx);
      if (event.status !== 'DRAFT' || (event.format === 'DAILY'
        ? event.endsAt.getTime() - now.getTime() < event.durationSeconds * 1000 : event.startsAt <= now)) {
        throw new ConflictException(event.format === 'DAILY'
          ? 'Publish a draft while a full sitting is still available' : 'Publish the draft before the opening time');
      }
      if (event.format === 'DAILY') {
        const dayStart = midnight(yangonDay(event.startsAt));
        const occupied = await tx.competitionEvent.findFirst({
          where: { format: 'DAILY', startsAt: { gte: dayStart, lt: new Date(dayStart.getTime() + dayMs) }, OR: [
            { status: { notIn: ['DRAFT', 'CANCELLED'] } }, { status: 'CANCELLED', entries: { some: {} } },
          ] },
        });
        if (occupied) throw new ConflictException('An official daily event already exists on this Myanmar date');
      }
      const revisions = event.questions.map((question) => question.revisionId);
      await this.checkQuestions(tx, event.subjectId, revisions);
      const monday = weekStart(yangonDay(event.startsAt));
      const sameSet = await tx.competitionEvent.findMany({
        where: { startsAt: { gte: monday, lt: new Date(monday.getTime() + 7 * dayMs) },
          status: { notIn: ['DRAFT', 'CANCELLED'] }, questions: { every: { revisionId: { in: revisions } } } },
        select: { _count: { select: { questions: true } } },
      });
      if (sameSet.some(({ _count }) => _count.questions === revisions.length)) {
        throw new ConflictException('A different question set is required for each daily event in this week');
      }
      const scheduled = await tx.competitionEvent.update({ where: { id }, data: { status: 'SCHEDULED' } });
      await audit(tx, actor, 'COMPETITION_PUBLISH', entity, id, { checksum: event.checksum });
      return scheduled;
    }, true);
  }

  cancel(actor: string, id: string, reason: string) {
    return this.db.serializable(async (tx) => {
      requireCode(await codesFor(tx, actor), p.competition);
      await lockEvent(tx, id);
      const event = await tx.competitionEvent.findUniqueOrThrow({ where: { id } });
      if (event.pairedAt || !liveStates.includes(event.status)) {
        throw new ConflictException('This event can no longer be cancelled');
      }
      const now = await this.clock.now(tx);
      await tx.$executeRaw`
        UPDATE "PracticeSession" SET "completedAt" = greatest("createdAt", least(deadline, ${now.toISOString()}::timestamp)), score = 0
        WHERE "competitionEventId" = ${id}::uuid AND "completedAt" IS NULL
      `;
      await tx.examSelection.deleteMany({ where: { item: { session: { competitionEventId: id } } } });
      await tx.competitionEntry.updateMany({
        where: { eventId: id, status: { not: 'INVALIDATED' } }, data: { status: 'INVALIDATED' },
      });
      const cancelled = await tx.competitionEvent.update({ where: { id }, data: { status: 'CANCELLED', finalizedAt: now } });
      await audit(tx, actor, 'COMPETITION_CANCEL', entity, id, { reason });
      return cancelled;
    });
  }

  invalidate(actor: string, entryId: string, reason: string) {
    return this.db.serializable(async (tx) => {
      requireCode(await codesFor(tx, actor), p.competition);
      const entry = await tx.competitionEntry.findUnique({ where: { id: entryId } });
      if (!entry) throw new NotFoundException('Competition entry not found');
      await lockEvent(tx, entry.eventId);
      const event = await tx.competitionEvent.findUniqueOrThrow({ where: { id: entry.eventId } });
      if (event.pairedAt || !liveStates.includes(event.status)) throw new ConflictException('Event is locked for ratings');
      const updated = await tx.competitionEntry.updateMany({ where: { id: entryId, status: 'VERIFIED' }, data: { status: 'INVALIDATED' } });
      if (!updated.count) throw new ConflictException('Only verified entries can be invalidated');
      await audit(tx, actor, 'COMPETITION_INVALIDATE', entity, event.id, { reason, entryId });
      return { status: 'INVALIDATED' };
    });
  }

  async entries(eventId: string, offset: number) {
    await this.requireEvent(eventId);
    return this.db.competitionEntry.findMany({
      where: { eventId }, include: { signals: { orderBy: { observedAt: 'desc' } } }, skip: offset, take: 25,
      orderBy: [{ status: 'desc' }, { score: { sort: 'desc', nulls: 'last' } }, { correctCount: 'desc' }, { durationMs: 'asc' }, { userId: 'asc' }],
    });
  }

  async logs(eventId: string, offset: number) {
    await this.requireEvent(eventId);
    return this.db.adminAuditLog.findMany({
      where: { entity, entityId: eventId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: offset, take: 25,
    });
  }

  async matches(eventId: string, offset: number) {
    await this.requireEvent(eventId);
    return this.db.ratedMatch.findMany({
      where: { eventId }, orderBy: { position: 'asc' }, skip: offset, take: 25, include: { changes: true },
    });
  }

  private async checkQuestions(tx: Prisma.TransactionClient, subjectId: string, ids: string[]) {
    const revisions = await tx.questionRevision.findMany({
      where: { id: { in: ids }, ...approved(subjectId) },
      select: { id: true, questionId: true, question: { select: { publishedRevisionId: true } } },
    });
    if (!ids.length || revisions.length !== ids.length || new Set(revisions.map((row) => row.questionId)).size !== ids.length
      || revisions.some((row) => row.id !== row.question.publishedRevisionId)) {
      throw new ConflictException('Use distinct current, approved, published ranked questions from the selected subject');
    }
  }

  private async requireEvent(id: string) {
    if (!await this.db.competitionEvent.count({ where: { id } })) throw new NotFoundException('Competition not found');
  }
}
