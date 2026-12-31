import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ByteLruCache,
  invalidateCatalogCache,
  resetAllCachesForTests,
  sharedCatalogCache,
} from '../src/catalog-cache';
import {
  available,
  buildChapter1Bundle,
  contentVersionFor,
  practicePool,
  topics,
} from '../src/learning-catalog';

describe('server-side shared catalog & asset cache', () => {
  beforeEach(() => {
    resetAllCachesForTests();
  });

  it('caches subjects, topics, pools, and isolates entitlements + bookmarks per user', async () => {
    const subjectId = randomUUID();
    const freeTopicId = randomUUID();
    const paidTopicId = randomUUID();
    const freeRevId = randomUUID();
    const freeQId = randomUUID();
    const paidRevId = randomUUID();
    const paidQId = randomUUID();
    const now = new Date('2026-12-01T00:00:00.000Z');

    const freeUser = randomUUID();
    const paidUser = randomUUID();

    const topicFindMany = vi.fn(async () => [
      {
        id: freeTopicId,
        name: 'Chapter 1',
        chapterNumber: 1,
        revisions: [
          { id: freeRevId, updatedAt: now, type: 'SINGLE_CHOICE', tags: ['subsection:1.1'], question: { premiumPackCode: null } },
        ],
      },
      {
        id: paidTopicId,
        name: 'Chapter 2',
        chapterNumber: 2,
        revisions: [
          { id: paidRevId, updatedAt: now, type: 'SINGLE_CHOICE', tags: ['subsection:2.1'], question: { premiumPackCode: null } },
        ],
      },
    ]);

    const topicFindFirst = vi.fn(async ({ where }: any) => {
      if (where.id === freeTopicId) {
        return { id: freeTopicId, name: 'Chapter 1', chapterNumber: 1, subject: { id: subjectId, name: 'Physics' } };
      }
      return null;
    });

    const revFindMany = vi.fn(async () => [
      {
        id: freeRevId,
        questionId: freeQId,
        prompt: 'What is SI unit of force?',
        type: 'SINGLE_CHOICE',
        tags: ['subsection:1.1'],
        difficulty: 'EASY',
        explanation: 'Newton',
        updatedAt: now,
        question: { premiumPackCode: null },
        image: null,
        explanationImage: null,
        options: [
          { id: randomUUID(), text: 'N', isCorrect: true },
          { id: randomUUID(), text: 'J', isCorrect: false },
        ],
      },
    ]);

    const bookmarkFindMany = vi.fn(async ({ where }: any) =>
      where.userId === paidUser ? [{ questionId: freeQId }] : [],
    );

    const entitlementFindMany = vi.fn(async ({ where }: any) =>
      where.userId === paidUser ? [{ scope: 'ALL', scopeKey: null }] : [],
    );

    // Presence of `$transaction` marks this as a top-level DB client eligible for caching.
    const db = {
      $transaction: async (fn: any) => fn(db),
      topic: { findMany: topicFindMany, findFirst: topicFindFirst },
      questionRevision: { findMany: revFindMany },
      questionBookmark: { findMany: bookmarkFindMany },
      userEntitlement: { findMany: entitlementFindMany },
    } as any;

    // 1. Topics: miss for free user, cache hit for paid user, still isolates locked state!
    const freeTopics = await topics(db, freeUser, subjectId, undefined, 'CURRENT');
    expect(freeTopics).toHaveLength(2);
    expect(freeTopics.find((t) => t.id === freeTopicId)?.locked).toBe(false);
    expect(freeTopics.find((t) => t.id === paidTopicId)?.locked).toBe(true);
    expect(topicFindMany).toHaveBeenCalledTimes(1);

    const paidTopics = await topics(db, paidUser, subjectId, undefined, 'CURRENT');
    expect(paidTopics.find((t) => t.id === paidTopicId)?.locked).toBe(false);
    expect(topicFindMany).toHaveBeenCalledTimes(1); // served from cache!

    // 2. Practice pool: miss for free user, hit for paid user with per-user bookmark overlay.
    const freePool = await practicePool(db, freeUser, {
      subjectId, topicId: freeTopicId, bank: 'CURRENT', quizType: 'SINGLE_CHOICE', subsection: '1.1',
    });
    expect(freePool.items[0]?.bookmarked).toBe(false);
    expect(revFindMany).toHaveBeenCalledTimes(1);

    const paidPool = await practicePool(db, paidUser, {
      subjectId, topicId: freeTopicId, bank: 'CURRENT', quizType: 'SINGLE_CHOICE', subsection: '1.1',
    });
    expect(paidPool.items[0]?.bookmarked).toBe(true);
    expect(revFindMany).toHaveBeenCalledTimes(1); // served from cache!

    // 3. knownVersion short-circuit skips bookmark query too.
    bookmarkFindMany.mockClear();
    const unchanged = await practicePool(db, freeUser, {
      subjectId, topicId: freeTopicId, bank: 'CURRENT', quizType: 'SINGLE_CHOICE', subsection: '1.1',
      knownVersion: freePool.version,
    });
    expect(unchanged.unchanged).toBe(true);
    expect(bookmarkFindMany).not.toHaveBeenCalled();

    // 4. Single-topic available() reuses cached pool snapshot.
    const count = await available(db, freeUser, {
      subjectId, topicIds: [freeTopicId], bank: 'CURRENT', quizType: 'SINGLE_CHOICE', subsection: '1.1',
    });
    expect(count).toBe(1);
    expect(revFindMany).toHaveBeenCalledTimes(1);

    // 5. Invalidation forces fresh DB reads while preserving immutable asset cache.
    sharedCatalogCache.assetBytes.set('asset-1', { bytes: Buffer.from('webp'), mime: 'image/webp' });
    invalidateCatalogCache();
    await topics(db, freeUser, subjectId, undefined, 'CURRENT');
    expect(topicFindMany).toHaveBeenCalledTimes(2);
    expect(sharedCatalogCache.assetBytes.get('asset-1')?.mime).toBe('image/webp');
  });

  it('bounds ByteLruCache by total bytes and evicts oldest entries', () => {
    const cache = new ByteLruCache<{ bytes: Buffer; mime: string }>(10, 10, 60_000);
    cache.set('a', { bytes: Buffer.alloc(6), mime: 'image/webp' });
    cache.set('b', { bytes: Buffer.alloc(4), mime: 'image/webp' });
    expect(cache.size).toBe(2);
    expect(cache.byteSize).toBe(10);

    // Access 'a' so 'b' becomes oldest
    expect(cache.get('a')).toBeDefined();
    cache.set('c', { bytes: Buffer.alloc(4), mime: 'image/webp' });
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('a')).toBeDefined();
    expect(cache.get('c')).toBeDefined();
    expect(cache.byteSize).toBe(10);
  });

  it('exports Chapter 1 bundle with deterministic topicVersion matching contentVersionFor', async () => {
    const subjectId = randomUUID();
    const topicId = randomUUID();
    const rev1 = randomUUID();
    const rev2 = randomUUID();
    const t1 = new Date('2026-12-01T10:00:00.000Z');
    const t2 = new Date('2026-12-02T10:00:00.000Z');

    const db = {
      topic: {
        findMany: async () => [
          {
            id: topicId,
            name: 'Chapter 1',
            chapterNumber: 1,
            subject: { id: subjectId, name: 'G12 Physics', schoolGrade: 'G12' },
            revisions: [
              {
                id: rev1, questionId: randomUUID(), prompt: 'Q1', type: 'SINGLE_CHOICE',
                tags: ['subsection:1.1'], explanation: 'E1', updatedAt: t1,
                image: null, explanationImage: null,
                options: [{ id: randomUUID(), text: 'A', isCorrect: true }],
              },
              {
                id: rev2, questionId: randomUUID(), prompt: 'Past Q', type: 'TRUE_FALSE',
                tags: ['past-question'], explanation: 'E2', updatedAt: t2,
                image: null, explanationImage: null,
                options: [{ id: randomUUID(), text: 'True', isCorrect: true }],
              },
            ],
          },
        ],
      },
    } as any;

    const bundle = await buildChapter1Bundle(db);
    expect(bundle.formatVersion).toBe(1);
    expect(bundle.topicCount).toBe(1);
    expect(bundle.questionCount).toBe(2);
    expect(bundle.topics[0]!.currentTopicVersion).toBe(contentVersionFor([{ id: rev1, updatedAt: t1 }]));
    expect(bundle.topics[0]!.pastTopicVersion).toBe(contentVersionFor([{ id: rev2, updatedAt: t2 }]));
    expect(bundle.topics[0]!.allTopicVersion).toBe(
      contentVersionFor([{ id: rev1, updatedAt: t1 }, { id: rev2, updatedAt: t2 }]),
    );
  });
});
