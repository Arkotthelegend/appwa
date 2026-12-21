import { ConflictException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import {
  bulkImportGrammarItemsInput,
  createGrammarItemInput,
  createGrammarTopicInput,
  updateGrammarItemInput,
  updateGrammarTopicInput,
} from '../src/grammar-contracts';
import {
  formatPublishedCatalog,
  GrammarNotes,
  normalizeNoteBlocks,
  slugifyGrammarTitle,
} from '../src/grammar-notes';
import type { Database } from '../src/database';

type TopicRow = {
  id: string;
  slug: string;
  group: 'STANDARD' | 'PAST_EXAM';
  title: string;
  rule: string | null;
  noteBlocks: unknown;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
};

type ItemRow = {
  id: string;
  topicId: string;
  position: number;
  prompt: string;
  answer: string;
  createdAt: Date;
  updatedAt: Date;
};

function mockDb() {
  const topics: TopicRow[] = [];
  const items: ItemRow[] = [];
  const audits: Array<{ actorId: string; action: string; entity: string; entityId: string; data: unknown }> = [];
  let seq = 1;

  const client = {
    grammarTopic: {
      findMany: vi.fn(async ({ where }: { where?: { status?: string } } = {}) => {
        const list = where?.status ? topics.filter((t) => t.status === where.status) : topics;
        return list.map((t) => ({
          ...t,
          items: items.filter((i) => i.topicId === t.id).sort((a, b) => a.position - b.position),
          _count: { items: items.filter((i) => i.topicId === t.id).length },
        }));
      }),
      findUnique: vi.fn(async ({ where }: { where: { id?: string; slug?: string } }) => {
        const found = where.id
          ? topics.find((t) => t.id === where.id)
          : topics.find((t) => t.slug === where.slug);
        if (!found) return null;
        return {
          ...found,
          items: items.filter((i) => i.topicId === found.id).sort((a, b) => a.position - b.position),
        };
      }),
      aggregate: vi.fn(async ({ where }: { where: { group: string } }) => {
        const matching = topics.filter((t) => t.group === where.group);
        return { _max: { sortOrder: matching.length ? Math.max(...matching.map((t) => t.sortOrder)) : null } };
      }),
      create: vi.fn(async ({ data }: { data: Omit<TopicRow, 'id' | 'createdAt' | 'updatedAt'> }) => {
        const now = new Date();
        const row: TopicRow = { ...data, id: `topic-${seq++}`, createdAt: now, updatedAt: now };
        topics.push(row);
        return row;
      }),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Partial<TopicRow> }) => {
        const row = topics.find((t) => t.id === where.id)!;
        Object.assign(row, data, { updatedAt: new Date() });
        return {
          ...row,
          items: items.filter((i) => i.topicId === row.id).sort((a, b) => a.position - b.position),
        };
      }),
      delete: vi.fn(async ({ where }: { where: { id: string } }) => {
        const idx = topics.findIndex((t) => t.id === where.id);
        const [removed] = topics.splice(idx, 1);
        for (let i = items.length - 1; i >= 0; i--) {
          if (items[i]!.topicId === where.id) items.splice(i, 1);
        }
        return removed;
      }),
    },
    grammarItem: {
      findMany: vi.fn(async ({ where }: { where: { topicId: string } }) =>
        items.filter((i) => i.topicId === where.topicId).sort((a, b) => a.position - b.position),
      ),
      findFirst: vi.fn(async ({ where }: { where: { id: string; topicId: string } }) =>
        items.find((i) => i.id === where.id && i.topicId === where.topicId) ?? null,
      ),
      aggregate: vi.fn(async ({ where }: { where: { topicId: string } }) => {
        const matching = items.filter((i) => i.topicId === where.topicId);
        return { _max: { position: matching.length ? Math.max(...matching.map((i) => i.position)) : null } };
      }),
      create: vi.fn(async ({ data }: { data: Omit<ItemRow, 'id' | 'createdAt' | 'updatedAt'> }) => {
        const now = new Date();
        const row: ItemRow = { ...data, id: `item-${seq++}`, createdAt: now, updatedAt: now };
        items.push(row);
        return row;
      }),
      createMany: vi.fn(async ({ data }: { data: Array<Omit<ItemRow, 'id' | 'createdAt' | 'updatedAt'>> }) => {
        const now = new Date();
        for (const entry of data) {
          items.push({ ...entry, id: `item-${seq++}`, createdAt: now, updatedAt: now });
        }
        return { count: data.length };
      }),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Partial<ItemRow> }) => {
        const row = items.find((i) => i.id === where.id)!;
        Object.assign(row, data, { updatedAt: new Date() });
        return row;
      }),
      delete: vi.fn(async ({ where }: { where: { id: string } }) => {
        const idx = items.findIndex((i) => i.id === where.id);
        return items.splice(idx, 1)[0];
      }),
    },
    adminAuditLog: {
      create: vi.fn(async ({ data }: { data: { actorId: string; action: string; entity: string; entityId: string; data: unknown } }) => {
        audits.push(data);
        return data;
      }),
    },
  };

  const db = {
    ...client,
    $transaction: async <T>(fn: (tx: typeof client) => Promise<T>) => fn(client),
  } as unknown as Database;

  return { db, topics, items, audits };
}

describe('grammar contracts and helpers', () => {
  it('generates OpenAPI schemas for all body contracts without throwing', () => {
    for (const schema of [
      createGrammarTopicInput,
      updateGrammarTopicInput,
      createGrammarItemInput,
      updateGrammarItemInput,
      bulkImportGrammarItemsInput,
    ]) {
      const jsonSchema = z.toJSONSchema(schema, { target: 'openapi-3.0', io: 'input', unrepresentable: 'any' });
      expect(jsonSchema).toBeTypeOf('object');
    }
  });

  it('validates topic, sentence, and bulk import payloads', () => {
    expect(createGrammarTopicInput.parse({ title: 'Present Simple' })).toMatchObject({
      group: 'STANDARD',
      status: 'PUBLISHED',
      noteBlocks: [],
    });
    expect(() => updateGrammarTopicInput.parse({})).toThrow();
    expect(() => createGrammarItemInput.parse({ prompt: '   ', answer: 'ok' })).toThrow();
    expect(
      bulkImportGrammarItemsInput.parse({
        items: [{ q: 'He goes.', a: 'She goes.' }, { prompt: 'A', answer: 'B' }],
      }),
    ).toMatchObject({ skipDuplicates: true });
    expect(() => bulkImportGrammarItemsInput.parse({ items: [{ q: 'Only q' }] })).toThrow();
  });

  it('slugifies titles, normalizes note blocks, and formats published catalog', () => {
    expect(slugifyGrammarTitle('Active Voice To Passive Voice!')).toBe('active_voice_to_passive_voice');
    expect(slugifyGrammarTitle('***')).toBe('grammar_topic');

    expect(
      normalizeNoteBlocks([
        { type: 'heading', text: ' Title ' },
        { type: 'invalid', text: 'skip' },
        { type: 'bullet', text: '   ' },
        { type: 'example', text: 'I **went** home.' },
      ]),
    ).toEqual([
      { type: 'heading', text: 'Title' },
      { type: 'example', text: 'I **went** home.' },
    ]);

    const t1 = new Date('2026-12-12T10:00:00.000Z');
    const t2 = new Date('2026-12-12T11:30:00.000Z');
    const formatted = formatPublishedCatalog([
      {
        slug: 'old_din',
        group: 'PAST_EXAM',
        title: 'Direct Indirect',
        rule: null,
        noteBlocks: [],
        updatedAt: t1,
        items: [{ prompt: 'Q1', answer: 'A1', updatedAt: t2 }],
      },
    ]);
    expect(formatted).toEqual({
      version: '2026-12-12T11:30:00.000Z',
      topics: [
        {
          id: 'old_din',
          group: 'past_exam',
          title: 'Direct Indirect',
          rule: null,
          noteBlocks: [],
          items: [{ q: 'Q1', a: 'A1' }],
        },
      ],
    });
  });
});

describe('GrammarNotes service', () => {
  it('creates, updates, bulk-imports, and deletes topics and items with audit entries', async () => {
    const { db, audits } = mockDb();
    const service = new GrammarNotes(db);

    const t1 = await service.createTopic('admin-1', createGrammarTopicInput.parse({ title: 'Used To' }));
    expect(t1.slug).toBe('used_to');

    const t2 = await service.createTopic('admin-1', createGrammarTopicInput.parse({ title: 'Used To' }));
    expect(t2.slug).toBe('used_to_2');

    await expect(
      service.createTopic('admin-1', createGrammarTopicInput.parse({ slug: 'used_to', title: 'Duplicate' })),
    ).rejects.toBeInstanceOf(ConflictException);

    const added = await service.addItem('admin-1', t1.id, { prompt: 'He smoked.', answer: 'He used to smoke.' });
    expect(added.position).toBe(0);

    const bulk = await service.bulkImportItems(
      'admin-1',
      t1.id,
      bulkImportGrammarItemsInput.parse({
        items: [
          { q: 'He smoked.', a: 'He used to smoke.' },
          { q: 'She walked.', a: 'She used to walk.' },
          { prompt: 'She walked.', answer: 'She used to walk.' },
        ],
      }),
    );
    expect(bulk).toEqual({ added: 1, skipped: 2, totalItems: 2 });

    expect((await service.publishedCatalog(false)).topics[0]).toMatchObject({ items: [], exerciseCount: 2 });
    const published = await service.publishedCatalog(true);
    expect(published.topics).toHaveLength(2);
    expect(published.topics[0]?.items).toEqual([
      { q: 'He smoked.', a: 'He used to smoke.' },
      { q: 'She walked.', a: 'She used to walk.' },
    ]);

    await service.updateTopic('admin-1', t1.id, { status: 'DRAFT' });
    expect((await service.publishedCatalog(true)).topics).toHaveLength(1);

    await service.deleteItem('admin-1', t1.id, added.id);
    expect((await service.adminGetTopic(t1.id)).items).toHaveLength(1);

    await service.deleteTopic('admin-1', t1.id);
    await expect(service.adminGetTopic(t1.id)).rejects.toBeInstanceOf(NotFoundException);

    expect(audits.map((a) => a.action)).toEqual([
      'grammar_topic.create',
      'grammar_topic.create',
      'grammar_item.create',
      'grammar_item.bulk_import',
      'grammar_topic.update',
      'grammar_item.delete',
      'grammar_topic.delete',
    ]);
  });
});
