import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { GrammarGroup, GrammarTopicStatus, Prisma } from '@prisma/client';
import { audit } from './audit';
import { Database } from './database';
import type {
  BulkImportGrammarItemsInput,
  CreateGrammarItemInput,
  CreateGrammarTopicInput,
  GrammarAdminListQuery,
  GrammarNoteBlock,
  UpdateGrammarItemInput,
  UpdateGrammarTopicInput,
} from './grammar-contracts';

const VALID_BLOCK_TYPES = new Set(['heading', 'paragraph', 'example', 'bullet']);

export function slugifyGrammarTitle(title: string): string {
  const normalized = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 72)
    .replace(/_+$/g, '');
  return normalized.length >= 2 ? normalized : 'grammar_topic';
}

export function normalizeNoteBlocks(raw: unknown): GrammarNoteBlock[] {
  if (!Array.isArray(raw)) return [];
  const out: GrammarNoteBlock[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const type = typeof (entry as { type?: unknown }).type === 'string' ? (entry as { type: string }).type : '';
    const text = typeof (entry as { text?: unknown }).text === 'string' ? (entry as { text: string }).text.trim() : '';
    if (VALID_BLOCK_TYPES.has(type) && text.length > 0) {
      out.push({ type: type as GrammarNoteBlock['type'], text });
    }
  }
  return out;
}

type PublishedTopicRow = {
  slug: string;
  group: GrammarGroup;
  title: string;
  rule: string | null;
  noteBlocks: unknown;
  updatedAt: Date;
  items: Array<{ prompt: string; answer: string; updatedAt: Date }>;
};

export function formatPublishedCatalog(topics: PublishedTopicRow[]) {
  let latestMs = 0;
  for (const topic of topics) {
    const tMs = topic.updatedAt.getTime();
    if (tMs > latestMs) latestMs = tMs;
    for (const item of topic.items) {
      const iMs = item.updatedAt.getTime();
      if (iMs > latestMs) latestMs = iMs;
    }
  }
  return {
    version: latestMs > 0 ? new Date(latestMs).toISOString() : '',
    topics: topics.map((topic) => ({
      id: topic.slug,
      group: topic.group === 'PAST_EXAM' ? 'past_exam' : 'standard',
      title: topic.title,
      rule: topic.rule,
      noteBlocks: normalizeNoteBlocks(topic.noteBlocks),
      items: topic.items.map((item) => ({ q: item.prompt, a: item.answer })),
    })),
  };
}

@Injectable()
export class GrammarNotes {
  constructor(@Inject(Database) private readonly db: Database) {}

  async publishedCatalog(exercises: boolean) {
    const topics = await this.db.grammarTopic.findMany({
      where: { status: 'PUBLISHED' },
      orderBy: [{ group: 'asc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }],
      select: {
        slug: true,
        group: true,
        title: true,
        rule: true,
        noteBlocks: true,
        updatedAt: true,
        items: {
          orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
          select: { prompt: true, answer: true, updatedAt: true },
        },
      },
    });
    const catalog = formatPublishedCatalog(topics);
    return { ...catalog, topics: catalog.topics.map(topic => ({
      ...topic, exerciseCount: topic.items.length, items: exercises ? topic.items : [],
    })) };
  }

  async adminListTopics(filter: GrammarAdminListQuery) {
    const where: Prisma.GrammarTopicWhereInput = {};
    if (filter.group) where.group = filter.group;
    if (filter.status) where.status = filter.status;
    if (filter.search) {
      where.OR = [
        { title: { contains: filter.search, mode: 'insensitive' } },
        { rule: { contains: filter.search, mode: 'insensitive' } },
        { slug: { contains: filter.search, mode: 'insensitive' } },
      ];
    }

    const rows = await this.db.grammarTopic.findMany({
      where,
      orderBy: [{ group: 'asc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }],
      select: {
        id: true,
        slug: true,
        group: true,
        title: true,
        rule: true,
        noteBlocks: true,
        status: true,
        sortOrder: true,
        updatedAt: true,
        _count: { select: { items: true } },
      },
    });

    return {
      items: rows.map((row) => ({
        id: row.id,
        slug: row.slug,
        group: row.group,
        title: row.title,
        rule: row.rule,
        status: row.status,
        sortOrder: row.sortOrder,
        noteBlockCount: normalizeNoteBlocks(row.noteBlocks).length,
        itemCount: row._count.items,
        updatedAt: row.updatedAt.toISOString(),
      })),
    };
  }

  async adminGetTopic(topicId: string) {
    const row = await this.db.grammarTopic.findUnique({
      where: { id: topicId },
      include: {
        items: {
          orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
          select: { id: true, position: true, prompt: true, answer: true, updatedAt: true },
        },
      },
    });
    if (!row) throw new NotFoundException('Grammar topic not found');
    return {
      id: row.id,
      slug: row.slug,
      group: row.group,
      title: row.title,
      rule: row.rule,
      noteBlocks: normalizeNoteBlocks(row.noteBlocks),
      status: row.status,
      sortOrder: row.sortOrder,
      updatedAt: row.updatedAt.toISOString(),
      items: row.items.map((item) => ({
        id: item.id,
        position: item.position,
        prompt: item.prompt,
        answer: item.answer,
        updatedAt: item.updatedAt.toISOString(),
      })),
    };
  }

  async createTopic(actorId: string, input: CreateGrammarTopicInput) {
    return this.db.$transaction(async (tx) => {
      const explicitSlug = input.slug?.trim();
      let slug: string;
      if (explicitSlug) {
        const existing = await tx.grammarTopic.findUnique({ where: { slug: explicitSlug }, select: { id: true } });
        if (existing) throw new ConflictException('A grammar topic with this slug already exists');
        slug = explicitSlug;
      } else {
        const base = slugifyGrammarTitle(input.title);
        const prefix = input.group === 'PAST_EXAM' && !base.startsWith('old_') ? `old_${base}` : base;
        slug = prefix;
        let suffix = 2;
        while (await tx.grammarTopic.findUnique({ where: { slug }, select: { id: true } })) {
          slug = `${prefix.slice(0, 72)}_${suffix++}`;
        }
      }

      let sortOrder = input.sortOrder;
      if (sortOrder === undefined) {
        const agg = await tx.grammarTopic.aggregate({
          where: { group: input.group },
          _max: { sortOrder: true },
        });
        sortOrder = (agg._max.sortOrder ?? -1) + 1;
      }

      const created = await tx.grammarTopic.create({
        data: {
          slug,
          group: input.group,
          title: input.title.trim(),
          rule: input.rule?.trim() || null,
          noteBlocks: input.noteBlocks as Prisma.InputJsonValue,
          status: input.status,
          sortOrder,
        },
      });

      await audit(tx, actorId, 'grammar_topic.create', 'grammar_topic', created.id, {
        slug: created.slug,
        title: created.title,
        group: created.group,
        status: created.status,
      });

      return {
        id: created.id,
        slug: created.slug,
        group: created.group,
        title: created.title,
        rule: created.rule,
        noteBlocks: normalizeNoteBlocks(created.noteBlocks),
        status: created.status,
        sortOrder: created.sortOrder,
        updatedAt: created.updatedAt.toISOString(),
        items: [],
      };
    });
  }

  async updateTopic(actorId: string, topicId: string, input: UpdateGrammarTopicInput) {
    return this.db.$transaction(async (tx) => {
      const existing = await tx.grammarTopic.findUnique({ where: { id: topicId } });
      if (!existing) throw new NotFoundException('Grammar topic not found');

      const data: Prisma.GrammarTopicUpdateInput = {};
      if (input.group !== undefined) data.group = input.group;
      if (input.title !== undefined) data.title = input.title.trim();
      if (input.rule !== undefined) data.rule = input.rule?.trim() || null;
      if (input.noteBlocks !== undefined) data.noteBlocks = input.noteBlocks as Prisma.InputJsonValue;
      if (input.status !== undefined) data.status = input.status;
      if (input.sortOrder !== undefined) data.sortOrder = input.sortOrder;

      const updated = await tx.grammarTopic.update({
        where: { id: topicId },
        data,
        include: {
          items: {
            orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
            select: { id: true, position: true, prompt: true, answer: true, updatedAt: true },
          },
        },
      });

      await audit(tx, actorId, 'grammar_topic.update', 'grammar_topic', topicId, {
        slug: updated.slug,
        status: updated.status as GrammarTopicStatus,
      });

      return {
        id: updated.id,
        slug: updated.slug,
        group: updated.group,
        title: updated.title,
        rule: updated.rule,
        noteBlocks: normalizeNoteBlocks(updated.noteBlocks),
        status: updated.status,
        sortOrder: updated.sortOrder,
        updatedAt: updated.updatedAt.toISOString(),
        items: updated.items.map((item) => ({
          id: item.id,
          position: item.position,
          prompt: item.prompt,
          answer: item.answer,
          updatedAt: item.updatedAt.toISOString(),
        })),
      };
    });
  }

  async deleteTopic(actorId: string, topicId: string) {
    return this.db.$transaction(async (tx) => {
      const existing = await tx.grammarTopic.findUnique({ where: { id: topicId } });
      if (!existing) throw new NotFoundException('Grammar topic not found');

      await tx.grammarTopic.delete({ where: { id: topicId } });
      await audit(tx, actorId, 'grammar_topic.delete', 'grammar_topic', topicId, {
        slug: existing.slug,
        title: existing.title,
      });
      return { deleted: true, id: topicId };
    });
  }

  async addItem(actorId: string, topicId: string, input: CreateGrammarItemInput) {
    return this.db.$transaction(async (tx) => {
      const topic = await tx.grammarTopic.findUnique({ where: { id: topicId }, select: { id: true, slug: true } });
      if (!topic) throw new NotFoundException('Grammar topic not found');

      let position = input.position;
      if (position === undefined) {
        const agg = await tx.grammarItem.aggregate({
          where: { topicId },
          _max: { position: true },
        });
        position = (agg._max.position ?? -1) + 1;
      }

      const item = await tx.grammarItem.create({
        data: {
          topicId,
          position,
          prompt: input.prompt.trim(),
          answer: input.answer.trim(),
        },
      });

      await tx.grammarTopic.update({ where: { id: topicId }, data: { updatedAt: new Date() } });
      await audit(tx, actorId, 'grammar_item.create', 'grammar_item', item.id, { topicId, slug: topic.slug });

      return {
        id: item.id,
        position: item.position,
        prompt: item.prompt,
        answer: item.answer,
        updatedAt: item.updatedAt.toISOString(),
      };
    });
  }

  async updateItem(actorId: string, topicId: string, itemId: string, input: UpdateGrammarItemInput) {
    return this.db.$transaction(async (tx) => {
      const existing = await tx.grammarItem.findFirst({ where: { id: itemId, topicId } });
      if (!existing) throw new NotFoundException('Grammar sentence not found');

      const data: Prisma.GrammarItemUpdateInput = {};
      if (input.prompt !== undefined) data.prompt = input.prompt.trim();
      if (input.answer !== undefined) data.answer = input.answer.trim();
      if (input.position !== undefined) data.position = input.position;

      const updated = await tx.grammarItem.update({ where: { id: itemId }, data });
      await tx.grammarTopic.update({ where: { id: topicId }, data: { updatedAt: new Date() } });
      await audit(tx, actorId, 'grammar_item.update', 'grammar_item', itemId, { topicId });

      return {
        id: updated.id,
        position: updated.position,
        prompt: updated.prompt,
        answer: updated.answer,
        updatedAt: updated.updatedAt.toISOString(),
      };
    });
  }

  async deleteItem(actorId: string, topicId: string, itemId: string) {
    return this.db.$transaction(async (tx) => {
      const existing = await tx.grammarItem.findFirst({ where: { id: itemId, topicId } });
      if (!existing) throw new NotFoundException('Grammar sentence not found');

      await tx.grammarItem.delete({ where: { id: itemId } });
      await tx.grammarTopic.update({ where: { id: topicId }, data: { updatedAt: new Date() } });
      await audit(tx, actorId, 'grammar_item.delete', 'grammar_item', itemId, { topicId });

      return { deleted: true, id: itemId };
    });
  }

  async bulkImportItems(actorId: string, topicId: string, input: BulkImportGrammarItemsInput) {
    return this.db.$transaction(async (tx) => {
      const topic = await tx.grammarTopic.findUnique({ where: { id: topicId }, select: { id: true, slug: true } });
      if (!topic) throw new NotFoundException('Grammar topic not found');

      const existing = await tx.grammarItem.findMany({
        where: { topicId },
        select: { prompt: true, answer: true, position: true },
        orderBy: { position: 'asc' },
      });

      const seen = new Set(existing.map((row) => `${row.prompt}\u0000${row.answer}`));
      let nextPosition = existing.reduce((max, row) => Math.max(max, row.position), -1) + 1;

      const toCreate: Array<{ topicId: string; position: number; prompt: string; answer: string }> = [];
      let skipped = 0;

      for (const raw of input.items) {
        const prompt = (raw.prompt ?? raw.q ?? '').trim();
        const answer = (raw.answer ?? raw.a ?? '').trim();
        if (!prompt || !answer) {
          skipped++;
          continue;
        }
        const key = `${prompt}\u0000${answer}`;
        if (input.skipDuplicates && seen.has(key)) {
          skipped++;
          continue;
        }
        seen.add(key);
        toCreate.push({ topicId, position: nextPosition++, prompt, answer });
      }

      if (toCreate.length > 0) {
        await tx.grammarItem.createMany({ data: toCreate });
        await tx.grammarTopic.update({ where: { id: topicId }, data: { updatedAt: new Date() } });
      }

      await audit(tx, actorId, 'grammar_item.bulk_import', 'grammar_topic', topicId, {
        slug: topic.slug,
        added: toCreate.length,
        skipped,
      });

      return {
        added: toCreate.length,
        skipped,
        totalItems: existing.length + toCreate.length,
      };
    });
  }
}
