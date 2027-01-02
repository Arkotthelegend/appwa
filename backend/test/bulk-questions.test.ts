import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as catalogCache from '../src/catalog-cache';
import type { Database } from '../src/database';
import { rolePermissions } from '../src/permissions';
import { Questions } from '../src/questions';
import { bulkCreateInput, bulkDuplicateInput } from '../src/workflow-contracts';

const topicId = randomUUID();
const actorId = randomUUID();
const assetId = randomUUID();

function makeMcq(prompt: string, overrides: Record<string, unknown> = {}) {
  return {
    topicId,
    prompt,
    explanation: '',
    options: [
      { text: 'CO2', isCorrect: false },
      { text: 'H2O', isCorrect: true },
    ],
    type: 'SINGLE_CHOICE' as const,
    difficulty: 'MEDIUM' as const,
    tags: [] as string[],
    references: [] as string[],
    imageId: null as string | null,
    explanationImageId: null as string | null,
    ...overrides,
  };
}

describe('bulk question contracts', () => {
  it('accepts valid bulk create payloads with defaults', () => {
    const parsed = bulkCreateInput.parse({ items: [makeMcq('What is water?')] });
    expect(parsed.rankedOnly).toBe(false);
    expect(parsed.mode).toBe('DRAFT');
    expect(parsed.skipDuplicates).toBe(false);
    expect(parsed.items).toHaveLength(1);
  });

  it('rejects empty items, >100 items, whitespace explanations, invalid mode, and extra fields', () => {
    expect(bulkCreateInput.safeParse({ items: [] }).success).toBe(false);
    expect(
      bulkCreateInput.safeParse({
        items: Array.from({ length: 101 }, (_, i) => makeMcq(`Question ${i}`)),
      }).success,
    ).toBe(false);
    expect(
      bulkCreateInput.safeParse({ items: [makeMcq('Q', { explanation: '   ' })] }).success,
    ).toBe(false);
    expect(
      bulkCreateInput.safeParse({ items: [makeMcq('Q')], mode: 'APPROVE' }).success,
    ).toBe(false);
    expect(
      bulkCreateInput.safeParse({ items: [makeMcq('Q')], extra: true }).success,
    ).toBe(false);
  });

  it('validates bulkDuplicateInput boundaries', () => {
    const parsed = bulkDuplicateInput.parse({
      topicId,
      items: [{ prompt: 'Water formula?' }],
    });
    expect(parsed.rankedOnly).toBe(false);
    expect(parsed.items[0]?.effectiveType).toBe('SINGLE_CHOICE');
    expect(bulkDuplicateInput.safeParse({ topicId, items: [] }).success).toBe(false);
    expect(
      bulkDuplicateInput.safeParse({
        topicId,
        items: Array.from({ length: 101 }, (_, i) => ({ prompt: `Q${i}` })),
      }).success,
    ).toBe(false);
  });
});

function createMockDb(options: {
  roleCodes: string[];
  existingQuestions?: { id: string; topicId: string; headRevision: { prompt: string; type: string; tags: string[] } | null }[];
  validTopics?: string[];
  ownedAssetIds?: string[];
  oppositeBankDuplicate?: boolean;
}) {
  let seq = 0;
  const createdQuestions: unknown[] = [];
  const createdRevisions: unknown[] = [];
  const createdDecisions: unknown[] = [];
  const createdAudits: unknown[] = [];

  const tx = {
    userRole: {
      findMany: vi.fn().mockResolvedValue(
        options.roleCodes.map((roleCode) => ({
          roleCode,
          role: {
            code: roleCode,
            permissions: (rolePermissions[roleCode as keyof typeof rolePermissions] ?? []).map((permissionCode) => ({
              permissionCode,
            })),
          },
        })),
      ),
    },
    topic: {
      findMany: vi.fn().mockImplementation(async ({ where }: { where: { id: { in: string[] } } }) => {
        const valid = new Set(options.validTopics ?? [topicId]);
        return where.id.in.filter((id) => valid.has(id)).map((id) => ({ id }));
      }),
    },
    questionAsset: {
      count: vi.fn().mockImplementation(async ({ where }: { where: { id: { in: string[] } } }) => {
        const owned = new Set(options.ownedAssetIds ?? []);
        return where.id.in.filter((id) => owned.has(id)).length;
      }),
    },
    question: {
      findMany: vi.fn().mockResolvedValue(options.existingQuestions ?? []),
      create: vi.fn().mockImplementation(async ({ data }: { data: Record<string, unknown> }) => {
        const id = `q-${++seq}`;
        createdQuestions.push({ id, ...data });
        return { id, ...data };
      }),
      update: vi.fn().mockResolvedValue({}),
    },
    questionRevision: {
      create: vi.fn().mockImplementation(async ({ data }: { data: Record<string, unknown> }) => {
        const id = `r-${seq}`;
        createdRevisions.push({ id, ...data });
        return { id, status: data.status ?? 'DRAFT', ...data };
      }),
    },
    reviewDecision: {
      createMany: vi.fn().mockImplementation(async ({ data }: { data: unknown[] }) => {
        createdDecisions.push(...data);
        return { count: data.length };
      }),
    },
    adminAuditLog: {
      createMany: vi.fn().mockImplementation(async ({ data }: { data: unknown[] }) => {
        createdAudits.push(...data);
        return { count: data.length };
      }),
    },
    $queryRaw: vi.fn().mockResolvedValue(options.oppositeBankDuplicate ? [{ id: 'opp-1' }] : []),
  };

  const db = {
    userRole: tx.userRole,
    question: tx.question,
    serializable: vi.fn().mockImplementation(async (work: (client: typeof tx) => Promise<unknown>) => work(tx)),
  } as unknown as Database;

  return { db, tx, createdQuestions, createdRevisions, createdDecisions, createdAudits };
}

describe('Questions.bulkCreate and Questions.bulkDuplicates', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects callers without question.create', async () => {
    const { db } = createMockDb({ roleCodes: ['QUESTION_EDITOR'] });
    const service = new Questions(db);
    await expect(
      service.bulkCreate(bulkCreateInput.parse({ items: [makeMcq('Q1')] }), actorId),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects rankedOnly bulk create without competition.manage', async () => {
    const { db } = createMockDb({ roleCodes: ['QUESTION_AUTHOR'] });
    const service = new Questions(db);
    await expect(
      service.bulkCreate(bulkCreateInput.parse({ items: [makeMcq('Q1')], rankedOnly: true }), actorId),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects missing topic or foreign image asset', async () => {
    const missingTopic = createMockDb({ roleCodes: ['QUESTION_AUTHOR'], validTopics: [] });
    await expect(
      new Questions(missingTopic.db).bulkCreate(
        bulkCreateInput.parse({ items: [makeMcq('Q1')] }),
        actorId,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    const foreignAsset = createMockDb({ roleCodes: ['QUESTION_AUTHOR'], ownedAssetIds: [] });
    await expect(
      new Questions(foreignAsset.db).bulkCreate(
        bulkCreateInput.parse({ items: [makeMcq('Q1', { imageId: assetId })] }),
        actorId,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('allows QUESTION_AUTHOR to bulk publish own public questions and invalidates cache', async () => {
    const cacheSpy = vi.spyOn(catalogCache, 'invalidateCatalogCache').mockImplementation(() => {});
    const mock = createMockDb({ roleCodes: ['QUESTION_AUTHOR'] });
    const result = await new Questions(mock.db).bulkCreate(
      bulkCreateInput.parse({
        items: [makeMcq('What is H2O?'), makeMcq('What is NaCl?')],
        mode: 'PUBLISH',
      }),
      actorId,
    );

    expect(result.createdCount).toBe(2);
    expect(result.skippedCount).toBe(0);
    expect(result.created.every((c) => c.status === 'PUBLISHED')).toBe(true);
    expect(mock.createdDecisions).toHaveLength(4); // SUBMITTED + APPROVED per question
    expect(mock.createdAudits).toHaveLength(8); // create, submit, approve, publish per question
    expect(cacheSpy).toHaveBeenCalledTimes(1);
  });

  it('skips existing DB duplicates (respecting FILL_BLANK vs SINGLE_CHOICE) and in-batch duplicates', async () => {
    const mock = createMockDb({
      roleCodes: ['SUPER_ADMIN'],
      existingQuestions: [
        {
          id: 'existing-mcq',
          topicId,
          headRevision: { prompt: '  Water  formula? ', type: 'SINGLE_CHOICE', tags: [] },
        },
      ],
    });
    const result = await new Questions(mock.db).bulkCreate(
      bulkCreateInput.parse({
        skipDuplicates: true,
        items: [
          makeMcq('water formula?'), // already_exists (SINGLE_CHOICE matches)
          makeMcq('water formula?', { tags: ['fill-blank'] }), // allowed (different effectiveType)
          makeMcq('New unique prompt'), // created
          makeMcq('new   unique prompt'), // duplicate_in_batch
        ],
      }),
      actorId,
    );

    expect(result.createdCount).toBe(2);
    expect(result.skippedCount).toBe(2);
    expect(result.skipped).toEqual([
      { index: 0, reason: 'already_exists', existingQuestionId: 'existing-mcq' },
      { index: 3, reason: 'duplicate_in_batch' },
    ]);
  });

  it('rejects PUBLISH when an opposite-bank historically published prompt matches', async () => {
    const mock = createMockDb({ roleCodes: ['SUPER_ADMIN'], oppositeBankDuplicate: true });
    await expect(
      new Questions(mock.db).bulkCreate(
        bulkCreateInput.parse({ items: [makeMcq('Shared prompt')], mode: 'PUBLISH' }),
        actorId,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('returns matching indices from bulkDuplicates scoped by effectiveType', async () => {
    const mock = createMockDb({
      roleCodes: ['QUESTION_AUTHOR'],
      existingQuestions: [
        {
          id: 'q-existing-blank',
          topicId,
          headRevision: { prompt: 'Water is ____', type: 'SINGLE_CHOICE', tags: ['fill-blank'] },
        },
      ],
    });
    const res = await new Questions(mock.db).bulkDuplicates(
      bulkDuplicateInput.parse({
        topicId,
        items: [
          { prompt: 'water is ____', effectiveType: 'SINGLE_CHOICE' },
          { prompt: 'water is ____', effectiveType: 'FILL_BLANK' },
        ],
      }),
      actorId,
    );
    expect(res).toEqual({ matches: [{ index: 1, existingQuestionId: 'q-existing-blank' }] });
  });
});
