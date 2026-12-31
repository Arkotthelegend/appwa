import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Curriculum } from './curriculum';
import { Database } from './database';
import type { CollectionStart, LearningStart } from './contracts';
import { bankScope, type PracticeBank, chooseRevisions, publicPublication, retryRevisions, type QuestionPool } from './learning-catalog';
import { readableRevision } from './entitlements';
import { sharedCatalogCache } from './catalog-cache';
import { blankAnswerNormalize, FILL_BLANK_TAG } from './github-import-content';

export const itemView = {
  id: true, position: true,
  revision: { select: {
    id: true, questionId: true, prompt: true, type: true,
    image: { select: { id: true, alt: true } },
    options: { orderBy: { position: 'asc' }, select: { id: true, text: true } },
  } },
} satisfies Prisma.PracticeItemSelect;

export const sessionView = {
  id: true, subjectId: true,
  items: { orderBy: { position: 'asc' }, select: itemView },
} satisfies Prisma.PracticeSessionSelect;

// Reuse option IDs for sync, retries and history. A miss maps to a non-key option;
// the practice UI only displays the answer key, never a substitute for the typed text.
export function blankChoice(options: { id: string; text: string; isCorrect: boolean }[], input: string) {
  const match = options.find(o => o.isCorrect && blankAnswerNormalize(o.text) === blankAnswerNormalize(input));
  const selected = match ?? options.find(o => !o.isCorrect);
  if (!selected) throw new BadRequestException('Invalid answer key');
  return selected.id;
}

export function gradeOption<T extends { id: string; isCorrect: boolean }>(options: T[], optionId: string) {
  const selected = options.find((option) => option.id === optionId);
  if (!selected) throw new BadRequestException('That option does not belong to this question');
  return selected.isCorrect;
}

export function gradeChoices(options: { id: string; isCorrect: boolean }[], optionIds: string[], multiple: boolean) {
  if (!multiple && optionIds.length !== 1) throw new BadRequestException('Choose one option');
  if (!optionIds.length || new Set(optionIds).size !== optionIds.length) {
    throw new BadRequestException('Choose valid options for this question type');
  }
  if (optionIds.some((optionId) => !options.some((option) => option.id === optionId))) {
    throw new BadRequestException('That option does not belong to this question');
  }
  const correct = options.filter((option) => option.isCorrect).map((option) => option.id);
  return optionIds.length === correct.length && correct.every((optionId) => optionIds.includes(optionId));
}

export function updateProgress(
  tx: Prisma.TransactionClient, userId: string, subjectId: string, answered: number, correct: number,
) {
  return tx.progression.upsert({
    where: { userId_subjectId: { userId, subjectId } },
    create: { userId, subjectId, answered, correct },
    update: { answered: { increment: answered }, correct: { increment: correct } },
  });
}

@Injectable()
export class Practice {
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(Curriculum) private readonly curriculum: Curriculum,
  ) {}

  async subjects(userId: string, allowMultiple = false, bank?: PracticeBank) {
    const profile = await this.curriculum.requireProfile(this.db, userId);
    const cacheKey = `${profile?.schoolGrade ?? ''}:${profile?.subjectCombination ?? ''}:${allowMultiple}:${bank ?? ''}`;
    const cached = sharedCatalogCache.subjects.get(cacheKey);
    if (cached) return cached;
    const rows = await this.db.subject.findMany({
      where: {
        ...this.curriculum.subjectWhereFor(profile),
        topics: { some: { revisions: { some: {
          ...publicPublication, ...bankScope(bank), ...(allowMultiple ? {} : { type: { not: 'MULTIPLE_CHOICE' } }),
        } } } },
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: { id: true, name: true, schoolGrade: true, curriculumSubject: true, applicability: true },
    });
    sharedCatalogCache.subjects.set(cacheKey, rows);
    return rows;
  }

  start(userId: string, subjectId: string, requestId: string, allowMultiple = false) {
    return this.db.serializable(async (tx) => {
      await this.curriculum.assertSubjectEligible(tx, userId, subjectId);
      const existing = await tx.practiceSession.findFirst({
        where: { id: requestId, userId, subjectId, mode: 'PRACTICE', source: 'ONLINE' }, select: sessionView,
      });
      if (existing) {
        await this.requireItems(tx, userId, existing.id);
        return existing;
      }
      const claimed = await tx.practiceSession.findUnique({ where: { id: requestId }, select: { id: true } });
      if (claimed) throw new ConflictException('Start a new practice request');
      const revisions = await tx.questionRevision.findMany({
        where: {
          ...publicPublication, topic: { subjectId }, AND: await readableRevision(tx, userId),
          NOT: { tags: { has: FILL_BLANK_TAG } },
          ...(allowMultiple ? {} : { type: { not: 'MULTIPLE_CHOICE' } }),
        },
        orderBy: [{ publishedAt: 'desc' }, { id: 'asc' }],
        take: 10,
        select: { id: true },
      });
      if (!revisions.length) throw new NotFoundException('This subject has no published questions');
      return tx.practiceSession.create({
        data: { id: requestId, userId, subjectId, items: {
          create: revisions.map((revision, position) => ({ revisionId: revision.id, position })),
        } },
        select: sessionView,
      });
    }, true);
  }

  startConfigured(userId: string, input: LearningStart | CollectionStart, pool: QuestionPool = 'CATALOG') {
    return this.db.serializable(async (tx) => {
      const { requestId, subjectId } = input;
      await this.curriculum.assertSubjectEligible(tx, userId, subjectId);
      const existing = await tx.practiceSession.findUnique({
        where: { id: requestId }, select: { ...sessionView, userId: true, mode: true, source: true },
      });
      if (existing) {
        if (existing.userId !== userId || existing.subjectId !== subjectId || existing.mode !== 'PRACTICE' || existing.source !== 'ONLINE') {
          throw new ConflictException('Start a new practice request');
        }
        await this.requireItems(tx, userId, existing.id);
        return { id: existing.id, subjectId: existing.subjectId, items: existing.items };
      }
      const revisions = 'retrySessionId' in input && input.retrySessionId
        ? await this.missedRevisions(tx, userId, subjectId, input.retrySessionId)
        : await chooseRevisions(tx, userId, input, input.questionCount ?? 10, pool,
          'questionId' in input ? input.questionId : undefined, 'allowMultiple' in input ? input.allowMultiple ?? true : true, this.curriculum);
      return tx.practiceSession.create({
        data: { id: requestId, userId, subjectId, items: {
          create: revisions.map((revision, position) => ({ revisionId: revision.id, position })),
        } },
        select: sessionView,
      });
    }, true);
  }

  private async missedRevisions(tx: Prisma.TransactionClient, userId: string, subjectId: string, sessionId: string) {
    const session = await tx.practiceSession.findFirst({
      where: { id: sessionId, userId, subjectId, mode: 'PRACTICE', completedAt: { not: null }, competitionEventId: null },
      select: { items: { orderBy: { position: 'asc' }, select: {
        answer: { select: { isCorrect: true } }, revision: { select: { questionId: true } },
      } } },
    });
    if (!session) throw new NotFoundException('Completed practice session not found');
    const questions = session.items.filter(({ answer }) => answer?.isCorrect !== true).map(({ revision }) => revision.questionId);
    const revisions = await retryRevisions(tx, userId, subjectId, questions);
    if (!revisions.length) throw new NotFoundException('No missed questions are available to retry');
    return revisions;
  }

  answer(userId: string, sessionId: string, itemId: string, response: string[] | string) {
    return this.db.serializable(async (tx) => {
      const item = await tx.practiceItem.findFirst({
        where: { id: itemId, sessionId, session: { userId, mode: 'PRACTICE', source: 'ONLINE' } },
        include: {
          session: { select: { subjectId: true, completedAt: true } },
          answer: { include: { selections: { select: { optionId: true } } } },
          revision: { select: {
            type: true, tags: true, explanation: true, explanationImage: { select: { id: true, alt: true } },
            options: { orderBy: { position: 'asc' }, select: { id: true, text: true, isCorrect: true } },
          } },
        },
      });
      if (!item) throw new NotFoundException('Practice question not found');
      if (!await tx.questionRevision.count({ where: { id: item.revisionId, AND: await readableRevision(tx, userId) } })) {
        throw new ForbiddenException({ code: 'PREMIUM_LOCKED', message: 'This question requires active account access' });
      }
      if (typeof response === 'string' && (item.revision.type !== 'SINGLE_CHOICE' || !item.revision.tags.includes('fill-blank'))) {
        throw new BadRequestException('Select an option for this question');
      }
      const optionIds = typeof response === 'string' ? [blankChoice(item.revision.options, response)] : response;
      const correctOptionIds = item.revision.options.filter((option) => option.isCorrect).map((option) => option.id);
      if (!correctOptionIds[0]) throw new Error('A published revision has no correct option');
      if (item.answer) {
        const previous = item.answer.selections.map((selection) => selection.optionId);
        if (previous.length !== optionIds.length || !previous.every((optionId) => optionIds.includes(optionId))) {
          throw new ConflictException('This answer is already saved');
        }
      }
      const optionId = optionIds[0];
      if (!optionId) throw new BadRequestException('Choose an option');
      const isCorrect = item.answer?.isCorrect ?? gradeChoices(item.revision.options, optionIds, item.revision.type === 'MULTIPLE_CHOICE');
      if (!item.answer) {
        if (item.session.completedAt) throw new ConflictException('This practice session is complete');
        await tx.answer.create({ data: { itemId, revisionId: item.revisionId, optionId, isCorrect } });
        await tx.answerSelection.createMany({
          data: optionIds.map((selectedId) => ({ itemId, revisionId: item.revisionId, optionId: selectedId })),
        });
        if (item.session.subjectId) await updateProgress(tx, userId, item.session.subjectId, 1, Number(isCorrect));
      }
      const remaining = await tx.practiceItem.count({ where: { sessionId, answer: null } });
      if (!remaining) {
        await tx.practiceSession.updateMany({ where: { id: sessionId, completedAt: null }, data: { completedAt: new Date() } });
      }
      return {
        isCorrect, correctOptionId: correctOptionIds[0], correctOptionIds,
        explanation: item.revision.explanation, explanationImage: item.revision.explanationImage, remaining,
      };
    }, true);
  }

  async result(userId: string, sessionId: string) {
    const session = await this.db.practiceSession.findFirst({
      where: { id: sessionId, userId, mode: 'PRACTICE' },
      select: { id: true, completedAt: true, items: { select: { answer: { select: { isCorrect: true } } } } },
    });
    if (!session) throw new NotFoundException('Practice session not found');
    return {
      id: session.id, completedAt: session.completedAt, total: session.items.length,
      answered: session.items.filter(({ answer }) => answer !== null).length,
      correct: session.items.filter(({ answer }) => answer?.isCorrect).length,
    };
  }

  progress(userId: string) {
    return this.db.progression.findMany({
      where: { userId }, orderBy: { updatedAt: 'desc' },
      select: { subject: { select: { id: true, name: true } }, answered: true, correct: true },
    });
  }

  private async requireItems(tx: Prisma.TransactionClient, userId: string, sessionId: string) {
    const readable = await readableRevision(tx, userId);
    if (readable.OR && await tx.practiceItem.count({ where: { sessionId, revision: { NOT: readable } } })) {
      throw new ForbiddenException({ code: 'PREMIUM_LOCKED', message: 'This session contains locked questions' });
    }
  }
}
