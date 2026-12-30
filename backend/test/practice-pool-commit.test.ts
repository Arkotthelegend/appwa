import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { type QuestionType } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { Assets } from '../src/assets';
import { type Environment } from '../src/config';
import { practiceCommitInput, practicePoolQuery } from '../src/contracts';
import { Curriculum } from '../src/curriculum';
import { Database } from '../src/database';
import { contentVersionFor, practicePool, topics } from '../src/learning-catalog';
import { LearningClock } from '../src/learning-clock';
import { LearningSessions } from '../src/learning-sessions';

describe('practice pool & commit contracts', () => {
  it('validates practicePoolQuery strictly', () => {
    const subjectId = randomUUID();
    const topicId = randomUUID();
    expect(practicePoolQuery.parse({ subjectId, topicId })).toEqual({ subjectId, topicId });
    expect(
      practicePoolQuery.parse({
        subjectId,
        topicId,
        bank: 'CURRENT',
        quizType: 'FILL_BLANK',
        subsection: '1.2',
        knownVersion: 'abcdef0123456789',
      }),
    ).toMatchObject({ bank: 'CURRENT', quizType: 'FILL_BLANK', subsection: '1.2', knownVersion: 'abcdef0123456789' });

    for (const bad of [
      { subjectId },
      { topicId },
      { subjectId, topicId, quizType: 'ESSAY' },
      { subjectId, topicId, bank: 'OTHER' },
      { subjectId, topicId, subsection: '   ' },
      { subjectId, topicId, knownVersion: '' },
      { subjectId, topicId, extra: '1' },
    ]) {
      expect(practicePoolQuery.safeParse(bad).success).toBe(false);
    }
  });

  it('validates practiceCommitInput strictly', () => {
    const sessionId = randomUUID();
    const subjectId = randomUUID();
    const itemId = randomUUID();
    const revisionId = randomUUID();
    const optionId = randomUUID();
    const startedAt = '2026-12-30T10:00:00.000Z';

    expect(
      practiceCommitInput.parse({
        sessionId,
        subjectId,
        startedAt,
        completedAt: '2026-12-30T10:02:00.000Z',
        items: [{ itemId, revisionId, optionIds: [optionId], answeredAt: '2026-12-30T10:01:00.000Z' }],
      }),
    ).toMatchObject({ sessionId, subjectId });

    // Unanswered item is allowed
    expect(
      practiceCommitInput.safeParse({
        sessionId,
        subjectId,
        startedAt,
        items: [{ itemId, revisionId }],
      }).success,
    ).toBe(true);

    // Rejects both optionIds and text
    expect(
      practiceCommitInput.safeParse({
        sessionId,
        subjectId,
        startedAt,
        items: [{ itemId, revisionId, optionIds: [optionId], text: 'answer' }],
      }).success,
    ).toBe(false);

    // Rejects empty items
    expect(
      practiceCommitInput.safeParse({ sessionId, subjectId, startedAt, items: [] }).success,
    ).toBe(false);

    // Rejects >50 items
    expect(
      practiceCommitInput.safeParse({
        sessionId,
        subjectId,
        startedAt,
        items: Array.from({ length: 51 }, () => ({ itemId: randomUUID(), revisionId: randomUUID() })),
      }).success,
    ).toBe(false);

    // Rejects duplicate itemIds
    expect(
      practiceCommitInput.safeParse({
        sessionId,
        subjectId,
        startedAt,
        items: [
          { itemId, revisionId },
          { itemId, revisionId: randomUUID() },
        ],
      }).success,
    ).toBe(false);

    // Rejects duplicate revisionIds
    expect(
      practiceCommitInput.safeParse({
        sessionId,
        subjectId,
        startedAt,
        items: [
          { itemId, revisionId },
          { itemId: randomUUID(), revisionId },
        ],
      }).success,
    ).toBe(false);

    // Rejects missing offset
    expect(
      practiceCommitInput.safeParse({
        sessionId,
        subjectId,
        startedAt: '2026-12-30T10:00:00',
        items: [{ itemId, revisionId }],
      }).success,
    ).toBe(false);
  });

  it('computes deterministic contentVersionFor regardless of input order', () => {
    expect(contentVersionFor([])).toBe('');
    const a = { id: '11111111-1111-1111-1111-111111111111', updatedAt: new Date('2026-12-01T00:00:00.000Z') };
    const b = { id: '22222222-2222-2222-2222-222222222222', updatedAt: new Date('2026-12-02T00:00:00.000Z') };
    const v1 = contentVersionFor([a, b]);
    const v2 = contentVersionFor([b, a]);
    expect(v1).toHaveLength(16);
    expect(v1).toBe(v2);

    const bUpdated = { ...b, updatedAt: new Date('2026-12-03T00:00:00.000Z') };
    expect(contentVersionFor([a, bUpdated])).not.toBe(v1);

    const c = { id: '33333333-3333-3333-3333-333333333333', updatedAt: b.updatedAt };
    expect(contentVersionFor([a, c])).not.toBe(v1);
  });

  it.skipIf(process.env.RUN_DB_TESTS !== '1')('supports scoped pool, contentVersion, batch commit, and revision asset reads', async () => {
    const db = new Database();
    const clock = new LearningClock();
    const curriculum = new Curriculum(db, clock, { CURRICULUM_REQUIRED: true } as Environment);
    const sessions = new LearningSessions(db, clock, curriculum);
    const assets = new Assets(db, curriculum);
    const user = await db.appUser.create({
      data: { id: randomUUID(), schoolGrade: 'G12', subjectCombination: 'BIO', displayName: 'Pool Test' },
    });
    const subject = await db.subject.create({
      data: { name: `Pool-${randomUUID()}`, schoolGrade: 'G12', curriculumSubject: 'PHYSICS', applicability: 'COMMON' },
    });
    const freeTopic = await db.topic.create({ data: { subjectId: subject.id, name: 'Chapter 1', chapterNumber: 1 } });
    const lockedTopic = await db.topic.create({ data: { subjectId: subject.id, name: 'Chapter 2', chapterNumber: 2 } });
    const asset = await db.questionAsset.create({
      data: { ownerId: user.id, mime: 'image/webp', alt: 'Diagram', bytes: new Uint8Array([82, 73, 70, 70]) },
    });
    const createdRevisionIds: string[] = [];
    const createdQuestionIds: string[] = [];
    const add = async (
      topicId: string,
      type: QuestionType,
      tags: string[],
      options: { text: string; isCorrect: boolean }[],
      extra?: { rankedOnly?: boolean; imageId?: string },
    ) => {
      const q = await db.question.create({ data: { topicId, rankedOnly: extra?.rankedOnly ?? false } });
      createdQuestionIds.push(q.id);
      const rev = await db.questionRevision.create({
        data: {
          topicId, questionId: q.id, type, tags, number: 1, prompt: `Prompt ${randomUUID()}`,
          explanation: 'Explanation text', status: 'PUBLISHED', approvedAt: new Date(), publishedAt: new Date(),
          imageId: extra?.imageId,
          options: { create: options.map((o, position) => ({ ...o, position })) },
        },
        include: { options: { orderBy: { position: 'asc' } } },
      });
      createdRevisionIds.push(rev.id);
      await db.question.update({ where: { id: q.id }, data: { publishedRevisionId: rev.id } });
      return rev;
    };

    try {
      const mcq11 = await add(freeTopic.id, 'SINGLE_CHOICE', ['subsection:1.1'], [
        { text: 'A', isCorrect: true }, { text: 'B', isCorrect: false },
      ], { imageId: asset.id });
      const mcq12 = await add(freeTopic.id, 'SINGLE_CHOICE', ['subsection:1.2'], [
        { text: 'C', isCorrect: true }, { text: 'D', isCorrect: false },
      ]);
      const tf11 = await add(freeTopic.id, 'TRUE_FALSE', ['subsection:1.1'], [
        { text: 'True', isCorrect: true }, { text: 'False', isCorrect: false },
      ]);
      const blank = await add(freeTopic.id, 'SINGLE_CHOICE', ['fill-blank', 'subsection:1.1'], [
        { text: 'Blue Sky', isCorrect: true }, { text: '—', isCorrect: false },
      ]);
      const multi = await add(freeTopic.id, 'MULTIPLE_CHOICE', ['subsection:1.1'], [
        { text: 'X', isCorrect: true }, { text: 'Y', isCorrect: true }, { text: 'Z', isCorrect: false },
      ]);
      const ranked = await add(freeTopic.id, 'SINGLE_CHOICE', ['subsection:1.1'], [
        { text: 'R1', isCorrect: true }, { text: 'R2', isCorrect: false },
      ], { rankedOnly: true });
      const locked = await add(lockedTopic.id, 'SINGLE_CHOICE', ['subsection:2.1'], [
        { text: 'L1', isCorrect: true }, { text: 'L2', isCorrect: false },
      ]);

      const topicList = await topics(db, user.id, subject.id, curriculum, 'CURRENT') as Array<{
        id: string;
        locked: boolean;
        contentVersion?: string;
      }>;
      const freeInfo = topicList.find((t) => t.id === freeTopic.id)!;
      const lockedInfo = topicList.find((t) => t.id === lockedTopic.id)!;
      expect(freeInfo.contentVersion).toHaveLength(16);
      expect(lockedInfo.contentVersion).toBe('');

      const pool11 = await practicePool(db, user.id, {
        subjectId: subject.id, topicId: freeTopic.id, bank: 'CURRENT', quizType: 'SINGLE_CHOICE', subsection: '1.1',
      }, curriculum);
      expect(pool11.unchanged).toBe(false);
      expect(pool11.topicVersion).toBe(freeInfo.contentVersion);
      expect(pool11.items.map((item) => item.revisionId)).toEqual([mcq11.id]);
      expect(pool11.items[0]!.options.some((o) => o.isCorrect)).toBe(true);

      const pool11Unchanged = await practicePool(db, user.id, {
        subjectId: subject.id, topicId: freeTopic.id, bank: 'CURRENT', quizType: 'SINGLE_CHOICE', subsection: '1.1',
        knownVersion: pool11.version,
      }, curriculum);
      expect(pool11Unchanged.unchanged).toBe(true);
      expect(pool11Unchanged.items).toEqual([]);
      expect(pool11Unchanged.count).toBe(1);

      const img = await assets.revisionRead(user.id, mcq11.id, asset.id);
      expect(img.mime).toBe('image/webp');
      await expect(assets.revisionRead(user.id, locked.id, asset.id)).rejects.toThrow();
      await expect(assets.revisionRead(user.id, ranked.id, asset.id)).rejects.toThrow();

      const sessionId = randomUUID();
      const startedAt = new Date(Date.now() - 30_000).toISOString();
      const commitPayload = {
        sessionId,
        subjectId: subject.id,
        startedAt,
        items: [
          { itemId: randomUUID(), revisionId: mcq11.id, optionIds: [mcq11.options[0]!.id] },
          { itemId: randomUUID(), revisionId: mcq12.id, optionIds: [mcq12.options[1]!.id] },
          { itemId: randomUUID(), revisionId: tf11.id, optionIds: [tf11.options[0]!.id] },
          { itemId: randomUUID(), revisionId: blank.id, text: '  blue   sky! ' },
          { itemId: randomUUID(), revisionId: multi.id, optionIds: [multi.options[0]!.id, multi.options[1]!.id] },
        ],
      };
      const committed = await sessions.commitPractice(user.id, commitPayload);
      expect(committed.status).toBe('COMPLETED');
      expect(committed.result).toMatchObject({ total: 5, answered: 5, correct: 4, incorrect: 1, unanswered: 0 });
      const progress = await db.progression.findUnique({ where: { userId_subjectId: { userId: user.id, subjectId: subject.id } } });
      expect(progress).toMatchObject({ answered: 5, correct: 4 });

      const repeated = await sessions.commitPractice(user.id, commitPayload);
      expect(repeated.id).toBe(sessionId);
      const progressAfterRetry = await db.progression.findUnique({ where: { userId_subjectId: { userId: user.id, subjectId: subject.id } } });
      expect(progressAfterRetry).toMatchObject({ answered: 5, correct: 4 });

      await expect(sessions.commitPractice(user.id, {
        sessionId: randomUUID(),
        subjectId: subject.id,
        startedAt,
        items: [{ itemId: randomUUID(), revisionId: locked.id, optionIds: [locked.options[0]!.id] }],
      })).rejects.toThrow();
      await expect(sessions.commitPractice(user.id, {
        sessionId: randomUUID(),
        subjectId: subject.id,
        startedAt,
        items: [{ itemId: randomUUID(), revisionId: ranked.id, optionIds: [ranked.options[0]!.id] }],
      })).rejects.toThrow();
    } finally {
      await db.answerSelection.deleteMany({ where: { revisionId: { in: createdRevisionIds } } });
      await db.answer.deleteMany({ where: { revisionId: { in: createdRevisionIds } } });
      await db.practiceItem.deleteMany({ where: { session: { userId: user.id } } });
      await db.practiceSession.deleteMany({ where: { userId: user.id } });
      await db.progression.deleteMany({ where: { userId: user.id } });
      await db.question.updateMany({ where: { id: { in: createdQuestionIds } }, data: { publishedRevisionId: null, headRevisionId: null } });
      await db.questionOption.deleteMany({ where: { revisionId: { in: createdRevisionIds } } });
      await db.questionRevision.deleteMany({ where: { id: { in: createdRevisionIds } } });
      await db.question.deleteMany({ where: { id: { in: createdQuestionIds } } });
      await db.questionAsset.deleteMany({ where: { id: asset.id } });
      await db.topic.deleteMany({ where: { subjectId: subject.id } });
      await db.subject.deleteMany({ where: { id: subject.id } });
      await db.appUser.deleteMany({ where: { id: user.id } });
      await db.$disconnect();
    }
  }, 20000);
});
