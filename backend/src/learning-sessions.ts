import { BadRequestException, ConflictException, ForbiddenException, GoneException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { LearningMode, Prisma } from '@prisma/client';
import type { z } from 'zod';
import type { examInput, examSubmitInput, PracticeCommitInput } from './contracts';
import { Curriculum } from './curriculum';
import { Database } from './database';
import { catalogLabel, chooseRevisions, retryRevisions } from './learning-catalog';
import { blankChoice, gradeChoices, itemView, updateProgress } from './practice';
import { scoringRules } from './competition-rules';
import { DAILY_EXAM_SUBMIT_GRACE_MS } from './daily-exam-rules';
import { readableRevision } from './entitlements';
import { LearningClock } from './learning-clock';
export { LearningClock } from './learning-clock';

const selectionView = { select: { optionId: true } } as const;
const detailView = {
  id: true, userId: true, subjectId: true, mode: true, source: true, createdAt: true, deadline: true, completedAt: true,
  durationSeconds: true, score: true, subject: { select: catalogLabel },
  competitionEventId: true, competitionEvent: { select: { scoring: true, status: true } },
  competitionEntry: { select: { id: true, status: true } },
  dailyExamPaperId: true,
  dailyExamEntry: { select: { id: true, occurrenceId: true, status: true, occurrence: { select: { scoring: true, status: true } } } },
  items: {
    orderBy: { position: 'asc' },
    select: {
      ...itemView, revisionId: true, visited: true, marked: true,
      answer: { select: { isCorrect: true, selections: selectionView } },
      examSelections: selectionView,
      revision: { select: {
        ...itemView.revision.select, tags: true, explanation: true, explanationImage: { select: { id: true, alt: true } },
        options: { ...itemView.revision.select.options, select: { id: true, text: true, isCorrect: true } },
      } },
    },
  },
} satisfies Prisma.PracticeSessionSelect;
type Session = Prisma.PracticeSessionGetPayload<{ select: typeof detailView }>;
type ExamAnswer = { optionIds?: string[]; marked?: boolean };
const defaultScoring = { correct: 1, incorrect: 0, unanswered: 0 };

export function scoreFor(total: number, answered: number, correct: number, rules = defaultScoring) {
  return correct * rules.correct + (answered - correct) * rules.incorrect + (total - answered) * rules.unanswered;
}

export function sessionStatus(mode: LearningMode, completedAt: Date | null, deadline: Date | null) {
  if (!completedAt) return 'ACTIVE';
  return mode === 'EXAM' && deadline?.getTime() === completedAt.getTime() ? 'EXPIRED' : 'COMPLETED';
}

@Injectable()
export class LearningSessions {
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(LearningClock) private readonly clock: LearningClock,
    @Inject(Curriculum) private readonly curriculum: Curriculum,
  ) {}

  async startExam(userId: string, input: z.infer<typeof examInput>) {
    await this.expire(userId);
    await this.db.serializable(async (tx) => {
      await this.curriculum.assertSubjectEligible(tx, userId, input.subjectId);
      const existing = await tx.practiceSession.findUnique({ where: { id: input.requestId } });
      if (existing) {
        if (existing.userId !== userId || existing.mode !== 'EXAM' || existing.subjectId !== input.subjectId || existing.competitionEventId || existing.dailyExamPaperId) {
          throw new ConflictException('Start a new exam request');
        }
        return;
      }
      if (await tx.practiceSession.findFirst({ where: { userId, mode: 'EXAM', completedAt: null }, select: { id: true } })) {
        throw new ConflictException({ code: 'ACTIVE_EXAM', message: 'Resume your active exam' });
      }
      const revisions = await chooseRevisions(tx, userId, input, input.questionCount, 'CATALOG', undefined, true, this.curriculum, false);
      const durationSeconds = input.durationMinutes * 60;
      const createdAt = await this.clock.now(tx);
      await tx.practiceSession.create({ data: {
        id: input.requestId, userId, subjectId: input.subjectId, mode: 'EXAM', durationSeconds, createdAt,
        deadline: new Date(createdAt.getTime() + durationSeconds * 1000),
        items: { create: revisions.map(({ id: revisionId }, position) => ({ revisionId, position })) },
      } });
    }, true);
    return this.state(userId, input.requestId, 'EXAM');
  }

  async active(userId: string, mode: LearningMode) {
    const session = await this.db.practiceSession.findFirst({
      where: { userId, mode, completedAt: null, source: 'ONLINE' }, select: { id: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    // Returning the just-expired result also lets a reconnecting client see the outcome.
    return { session: session ? await this.state(userId, session.id, mode) : null };
  }

  state(userId: string, id: string, mode: LearningMode) {
    if (mode === 'EXAM') {
      return this.exam(userId, id, (tx, session, now) => this.view(tx, session, now), { allowDailyExamGrace: true });
    }
    return this.db.$transaction(async (tx) => this.view(tx, await this.owned(tx, userId, id, mode), await this.clock.now(tx)));
  }

  async result(userId: string, id: string, mode: LearningMode) {
    const session = await this.state(userId, id, mode);
    if (!session.result) throw new ConflictException('Finish the session to view its result');
    return session;
  }

  completePractice(userId: string, id: string) {
    return this.db.serializable(async (tx) => {
      const session = await this.owned(tx, userId, id, 'PRACTICE');
      if (session.source !== 'ONLINE') throw new NotFoundException('Online practice session not found');
      const now = await this.clock.now(tx);
      if (!session.completedAt) {
        await tx.practiceSession.update({ where: { id }, data: { completedAt: now } });
        session.completedAt = now;
      }
      return this.view(tx, session, now);
    });
  }

  commitPractice(userId: string, input: PracticeCommitInput) {
    return this.db.serializable(async (tx) => {
      const existing = await tx.practiceSession.findUnique({
        where: { id: input.sessionId },
        select: { id: true, userId: true, subjectId: true, mode: true, completedAt: true },
      });
      if (existing) {
        if (existing.userId !== userId || existing.subjectId !== input.subjectId || existing.mode !== 'PRACTICE' || !existing.completedAt) {
          throw new ConflictException('Start a new practice request');
        }
        return this.view(tx, await this.owned(tx, userId, input.sessionId, 'PRACTICE'), await this.clock.now(tx));
      }
      await this.curriculum.assertSubjectEligible(tx, userId, input.subjectId);
      const now = await this.clock.now(tx);
      const revisionIds = input.items.map((item) => item.revisionId);
      const itemIds = input.items.map((item) => item.itemId);
      const revisions = await tx.questionRevision.findMany({
        where: {
          id: { in: revisionIds }, publishedAt: { not: null },
          status: { in: ['PUBLISHED', 'ARCHIVED'] },
          topic: { subjectId: input.subjectId }, question: { rankedOnly: false },
        },
        select: {
          id: true, questionId: true, type: true, tags: true,
          options: { orderBy: { position: 'asc' }, select: { id: true, text: true, isCorrect: true } },
        },
      });
      if (revisions.length !== input.items.length) throw new NotFoundException('Practice question not found');
      if (new Set(revisions.map((r) => r.questionId)).size !== revisions.length) {
        throw new BadRequestException('Duplicate question in practice session');
      }
      const readableCount = await tx.questionRevision.count({
        where: { id: { in: revisionIds }, AND: await readableRevision(tx, userId) },
      });
      if (readableCount !== revisionIds.length) {
        throw new ForbiddenException({ code: 'PREMIUM_LOCKED', message: 'This question requires active account access' });
      }
      if (await tx.practiceItem.count({ where: { id: { in: itemIds } } }) > 0) {
        throw new ConflictException('Start a new practice request');
      }
      const revisionById = new Map(revisions.map((r) => [r.id, r]));
      const startedMs = Math.min(now.getTime(), Math.max(0, Date.parse(input.startedAt)));
      const startedAt = new Date(startedMs);
      const grades: Prisma.AnswerCreateManyInput[] = [];
      const selections: Prisma.AnswerSelectionCreateManyInput[] = [];
      let maxAnsweredMs = startedMs;
      let correctCount = 0;

      for (const item of input.items) {
        if (item.optionIds === undefined && item.text === undefined) continue;
        const rev = revisionById.get(item.revisionId)!;
        let optionIds: string[];
        if (item.text !== undefined) {
          if (rev.type !== 'SINGLE_CHOICE' || !rev.tags.includes('fill-blank')) {
            throw new BadRequestException('Select an option for this question');
          }
          optionIds = [blankChoice(rev.options, item.text)];
        } else {
          if (!item.optionIds!.length) throw new BadRequestException('Choose an option');
          optionIds = item.optionIds!;
        }
        const isCorrect = gradeChoices(rev.options, optionIds, rev.type === 'MULTIPLE_CHOICE');
        const answeredMs = item.answeredAt
          ? Math.min(now.getTime(), Math.max(startedMs, Date.parse(item.answeredAt)))
          : now.getTime();
        if (answeredMs > maxAnsweredMs) maxAnsweredMs = answeredMs;
        const answeredAt = new Date(answeredMs);
        if (isCorrect) correctCount++;
        grades.push({ itemId: item.itemId, revisionId: item.revisionId, optionId: optionIds[0]!, isCorrect, answeredAt });
        selections.push(...optionIds.map((optionId) => ({ itemId: item.itemId, revisionId: item.revisionId, optionId })));
      }

      const completedMs = input.completedAt
        ? Math.min(now.getTime(), Math.max(maxAnsweredMs, Date.parse(input.completedAt)))
        : now.getTime();
      const completedAt = new Date(completedMs);

      await tx.practiceSession.create({
        data: {
          id: input.sessionId, userId, subjectId: input.subjectId,
          mode: 'PRACTICE', source: 'ONLINE', createdAt: startedAt, completedAt,
          items: { create: input.items.map((item, position) => ({ id: item.itemId, revisionId: item.revisionId, position })) },
        },
      });
      if (grades.length > 0) {
        await tx.answer.createMany({ data: grades });
        await tx.answerSelection.createMany({ data: selections });
        await updateProgress(tx, userId, input.subjectId, grades.length, correctCount);
      }
      return this.view(tx, await this.owned(tx, userId, input.sessionId, 'PRACTICE'), now);
    }, true);
  }

  async saveExamAnswer(userId: string, id: string, itemId: string, input: ExamAnswer) {
    const state = await this.exam(userId, id, async (tx, session, now) => {
      if (session.completedAt) return this.view(tx, session, now);
      const item = session.items.find((item) => item.id === itemId);
      if (!item) throw new NotFoundException('Exam question not found');
      if (!session.competitionEventId && !session.dailyExamPaperId &&
          !await tx.questionRevision.count({ where: { id: item.revisionId, AND: await readableRevision(tx, userId) } })) {
        throw new ForbiddenException({ code: 'PREMIUM_LOCKED', message: 'This question requires active account access' });
      }
      if (input.optionIds !== undefined) {
        if (input.optionIds.length) gradeChoices(item.revision.options, input.optionIds, item.revision.type === 'MULTIPLE_CHOICE');
        await tx.examSelection.deleteMany({ where: { itemId } });
        if (input.optionIds.length) await tx.examSelection.createMany({
          data: input.optionIds.map((optionId) => ({ itemId, revisionId: item.revisionId, optionId })),
        });
        item.examSelections = input.optionIds.map((optionId) => ({ optionId }));
      }
      await tx.practiceItem.update({ where: { id: itemId }, data: { visited: true, marked: input.marked } });
      item.visited = true;
      item.marked = input.marked ?? item.marked;
      return this.view(tx, session, now);
    }).catch(async (error: unknown) => {
      if (error instanceof BadRequestException || error instanceof NotFoundException) {
        const entry = await this.db.competitionEntry.findFirst({ where: { userId, examSessionId: id }, select: { id: true } });
        if (entry) await this.db.competitionSignal.createMany({ data: { entryId: entry.id, kind: 'INVALID_ANSWER' }, skipDuplicates: true });
      }
      throw error;
    });
    // Throw after commit, so the late write cannot roll back finalization.
    if (state.status === 'EXPIRED') throw new GoneException({ code: 'EXAM_EXPIRED', message: 'The exam deadline passed' });
    if (state.status === 'COMPLETED') throw new ConflictException('The exam was submitted');
    return state;
  }

  submitExam(
    userId: string,
    id: string,
    expected?: z.infer<typeof examSubmitInput>['expectedAnswers'],
    answers?: z.infer<typeof examSubmitInput>['answers'],
  ) {
    return this.exam(userId, id, async (tx, session, now, alreadyCompleted) => {
      if (alreadyCompleted && session.competitionEntry) {
        await tx.competitionSignal.createMany({
          data: { entryId: session.competitionEntry.id, kind: 'SUBMISSION_REPLAY' }, skipDuplicates: true,
        });
      }
      if (!session.completedAt && answers !== undefined) {
        const items = new Map(session.items.map(item => [item.id, item]));
        const isRanked = Boolean(session.competitionEventId || session.dailyExamPaperId);
        const readable = isRanked ? undefined : await readableRevision(tx, userId);
        const overrideAnswers = new Map<string, string[]>();
        for (const { itemId, optionIds } of answers) {
          const item = items.get(itemId);
          if (!item) throw new NotFoundException('Exam question not found');
          if (readable && !await tx.questionRevision.count({ where: { id: item.revisionId, AND: readable } })) {
            throw new ForbiddenException({ code: 'PREMIUM_LOCKED', message: 'This question requires active account access' });
          }
          if (optionIds.length) {
            gradeChoices(item.revision.options, optionIds, item.revision.type === 'MULTIPLE_CHOICE');
          }
          overrideAnswers.set(itemId, optionIds);
        }
        const effectiveCompletedAt = session.deadline && now.getTime() > session.deadline.getTime()
          ? session.deadline
          : now;
        await this.finalizeExam(tx, session, effectiveCompletedAt, overrideAnswers);
        return this.view(tx, session, now);
      }
      // The exam lock covers both this precondition and grading. A submit never writes answers.
      if (!session.completedAt && expected?.length) {
        const items = new Map(session.items.map(item => [item.id, item]));
        for (const { itemId, optionIds } of expected) {
          const saved = items.get(itemId)?.examSelections;
          if (!saved || saved.length !== optionIds.length || saved.some(row => !optionIds.includes(row.optionId))) {
            throw new ConflictException({ code: 'EXAM_ANSWERS_PENDING', message: 'Save your latest choices before submitting.' });
          }
        }
      }
      if (!session.completedAt) await this.finalizeExam(tx, session, now);
      return this.view(tx, session, now);
    }, { allowDailyExamGrace: answers !== undefined });
  }

  async expire(userId: string) {
    const now = await this.clock.now(this.db);
    const dailyCutoff = new Date(now.getTime() - DAILY_EXAM_SUBMIT_GRACE_MS);
    const session = await this.db.practiceSession.findFirst({
      where: {
        userId,
        mode: 'EXAM',
        completedAt: null,
        OR: [
          { dailyExamPaperId: null, deadline: { lte: now } },
          { dailyExamPaperId: { not: null }, deadline: { lte: dailyCutoff } },
        ],
      },
      select: { id: true },
    });
    if (session) await this.exam(userId, session.id, () => undefined, { allowDailyExamGrace: true });
  }

  private async owned(tx: Prisma.TransactionClient, userId: string, id: string, mode: LearningMode) {
    const session = await tx.practiceSession.findFirst({ where: { id, userId, mode }, select: detailView });
    if (!session) throw new NotFoundException('Session not found');
    return session;
  }

  private exam<T>(userId: string, id: string, work: (
    tx: Prisma.TransactionClient, session: Session, now: Date, alreadyCompleted: boolean,
  ) => T | Promise<T>, options?: { allowDailyExamGrace?: boolean }) {
    return this.db.$transaction(async (tx) => {
      const scope = await tx.practiceSession.findFirst({
        where: { id, userId, mode: 'EXAM' }, select: { competitionEventId: true },
      });
      if (!scope) throw new NotFoundException('Exam not found');
      // Event locks precede session locks, including cancellation and reconciliation.
      if (scope.competitionEventId) {
        await tx.$queryRaw`SELECT id FROM "CompetitionEvent" WHERE id = ${scope.competitionEventId}::uuid FOR SHARE`;
      }
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM "PracticeSession" WHERE id = ${id}::uuid AND "userId" = ${userId}::uuid
          AND mode = 'EXAM' FOR UPDATE
      `;
      if (!locked.length) throw new NotFoundException('Exam not found');
      const session = await this.owned(tx, userId, id, 'EXAM');
      const now = await this.clock.now(tx);
      const alreadyCompleted = session.completedAt !== null;
      const graceMs = options?.allowDailyExamGrace && session.dailyExamPaperId ? DAILY_EXAM_SUBMIT_GRACE_MS : 0;
      if (!session.completedAt && session.deadline!.getTime() + graceMs <= now.getTime()) {
        await this.finalizeExam(tx, session, session.deadline!);
      }
      return work(tx, session, now, alreadyCompleted);
    }, { isolationLevel: 'ReadCommitted', maxWait: 15_000, timeout: 15_000 });
  }

  private async finalizeExam(
    tx: Prisma.TransactionClient,
    session: Session,
    completedAt: Date,
    overrideAnswers?: Map<string, string[]>,
  ) {
    const grades: Prisma.AnswerCreateManyInput[] = [];
    const selections: Prisma.AnswerSelectionCreateManyInput[] = [];
    for (const item of session.items) {
      const optionIds = overrideAnswers?.get(item.id) ?? item.examSelections.map(({ optionId }) => optionId);
      if (!optionIds.length) continue;
      const isCorrect = gradeChoices(item.revision.options, optionIds, item.revision.type === 'MULTIPLE_CHOICE');
      const { id: itemId, revisionId } = item;
      grades.push({ itemId, revisionId, optionId: optionIds[0]!, isCorrect, answeredAt: completedAt });
      selections.push(...optionIds.map((optionId) => ({ itemId, revisionId, optionId })));
      item.answer = { isCorrect, selections: optionIds.map((optionId) => ({ optionId })) };
    }
    const correct = grades.filter(({ isCorrect }) => isCorrect).length;
    if (grades.length) {
      await tx.answer.createMany({ data: grades });
      await tx.answerSelection.createMany({ data: selections });
      if (session.items.some((item) => item.examSelections.length > 0)) {
        await tx.examSelection.deleteMany({ where: { item: { sessionId: session.id } } });
      }
      if (!session.competitionEventId && !session.dailyExamPaperId && session.subjectId) {
        await updateProgress(tx, session.userId, session.subjectId, grades.length, correct);
      }
    }
    const rules = session.competitionEvent
      ? scoringRules.parse(session.competitionEvent.scoring)
      : session.dailyExamEntry
        ? scoringRules.parse(session.dailyExamEntry.occurrence.scoring)
        : defaultScoring;
    const score = scoreFor(session.items.length, grades.length, correct, rules);
    await tx.practiceSession.update({ where: { id: session.id }, data: { completedAt, score } });
    if (session.competitionEventId) {
      if (!session.competitionEntry || session.competitionEntry.status !== 'IN_PROGRESS') throw new ConflictException('Ranked entry unavailable');
      const durationMs = completedAt.getTime() - session.createdAt.getTime();
      await tx.competitionEntry.update({ where: { id: session.competitionEntry.id }, data: {
        score, correctCount: correct, answeredCount: grades.length, durationMs, verifiedAt: await this.clock.now(tx), status: 'VERIFIED',
      } });
      if (grades.length > 0 && durationMs < grades.length * 1500) {
        await tx.competitionSignal.createMany({ data: { entryId: session.competitionEntry.id, kind: 'SHORT_DURATION' }, skipDuplicates: true });
      }
    }
    if (session.dailyExamPaperId) {
      if (!session.dailyExamEntry) throw new ConflictException('Daily exam entry unavailable');
      if (session.dailyExamEntry.status === 'IN_PROGRESS') {
        const durationMs = Math.max(0, completedAt.getTime() - session.createdAt.getTime());
        await tx.dailyExamEntry.update({
          where: { id: session.dailyExamEntry.id },
          data: {
            score,
            correctCount: correct,
            incorrectCount: grades.length - correct,
            unansweredCount: session.items.length - grades.length,
            answeredCount: grades.length,
            durationMs,
            verifiedAt: await this.clock.now(tx),
            status: 'VERIFIED',
          },
        });
      }
    }
    session.completedAt = completedAt;
    session.score = score;
  }

  private async view(tx: Prisma.TransactionClient, session: Session, serverNow: Date) {
    const { id, mode, subject, subjectId, createdAt, deadline, durationSeconds, completedAt, score } = session;
    const isRanked = Boolean(session.competitionEventId || session.dailyExamPaperId);
    const readable = isRanked ? undefined : await readableRevision(tx, session.userId);
    const allowed = readable?.OR && new Set((await tx.questionRevision.findMany({
      where: { id: { in: session.items.map((item) => item.revisionId) }, AND: readable }, select: { id: true },
    })).map((row) => row.id));
    const bookmarks = isRanked ? [] : await tx.questionBookmark.findMany({
      where: { userId: session.userId, questionId: { in: session.items.map(({ revision }) => revision.questionId) } },
      select: { questionId: true },
    });
    const bookmarkedIds = new Set(bookmarks.map(({ questionId }) => questionId));
    const accessLocked = Boolean(allowed && session.items.some((item) => !allowed.has(item.revisionId)));
    const items = session.items.filter((item) => !allowed || allowed.has(item.revisionId))
      .map(({ id, position, revision, visited, marked, examSelections, answer }) => {
      const { options, tags, explanation, explanationImage, ...question } = revision;
      const selectedIds = (answer?.selections ?? (completedAt ? [] : examSelections)).map(({ optionId }) => optionId);
      const reveal = !isRanked && (mode === 'EXAM' ? Boolean(completedAt) : Boolean(answer || completedAt));
      return {
        id, position, visited: visited || Boolean(answer), marked, selectedIds,
        bookmarked: bookmarkedIds.has(question.questionId),
        revision: { ...question,
          ...(mode === 'PRACTICE' && question.type === 'SINGLE_CHOICE' && tags?.includes('fill-blank') && { fillBlank: true }),
          options: options.map(({ id, text }) => ({ id, text })) },
        feedback: reveal ? {
          isCorrect: answer?.isCorrect ?? null, correctOptionIds: options.filter(({ isCorrect }) => isCorrect).map(({ id }) => id),
          explanation, explanationImage,
        } : null,
      };
    });
    const total = session.items.length;
    const answered = session.items.filter(({ answer }) => answer !== null).length;
    const correct = session.items.filter(({ answer }) => answer?.isCorrect).length;
    const result = completedAt ? {
      total, answered, correct, incorrect: answered - correct, unanswered: total - answered,
      accuracy: total ? correct / total : 0,
      durationSeconds: Math.max(0, Math.floor((completedAt.getTime() - createdAt.getTime()) / 1000)),
      score: score ?? scoreFor(total, answered, correct),
    } : null;
    const retryQuestionCount = completedAt && mode === 'PRACTICE' && !isRanked && subjectId
      ? (await retryRevisions(tx, session.userId, subjectId, session.items
        .filter(({ answer }) => answer?.isCorrect !== true).map(({ revision }) => revision.questionId))).length
      : 0;
    return { id, mode, subject, subjectId, createdAt, deadline, durationSeconds, completedAt, serverNow,
      competitionEventId: session.competitionEventId,
      dailyExamPaperId: session.dailyExamPaperId,
      dailyExamOccurrenceId: session.dailyExamEntry?.occurrenceId ?? null,
      status: sessionStatus(mode, completedAt, deadline), items, result, accessLocked, retryQuestionCount };
  }
}
