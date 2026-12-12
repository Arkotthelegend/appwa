import { z } from 'zod';

export const grammarGroup = z.enum(['STANDARD', 'PAST_EXAM']);
export const grammarStatus = z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']);
export const noteBlockType = z.enum(['heading', 'paragraph', 'example', 'bullet']);

export const noteBlockInput = z.strictObject({
  type: noteBlockType,
  text: z.string().trim().min(1).max(4000),
});

export const grammarAdminListQuery = z.strictObject({
  group: grammarGroup.optional(),
  status: grammarStatus.optional(),
  search: z.string().trim().max(120).optional(),
});

export const createGrammarTopicInput = z.strictObject({
  slug: z.string().trim().regex(/^[a-z0-9_]{2,80}$/).optional(),
  group: grammarGroup.default('STANDARD'),
  title: z.string().trim().min(1).max(160),
  rule: z.string().trim().max(160).nullable().optional(),
  noteBlocks: z.array(noteBlockInput).max(100).default([]),
  status: grammarStatus.default('PUBLISHED'),
  sortOrder: z.number().int().min(0).max(100000).optional(),
});

export const updateGrammarTopicInput = z.strictObject({
  group: grammarGroup.optional(),
  title: z.string().trim().min(1).max(160).optional(),
  rule: z.string().trim().max(160).nullable().optional(),
  noteBlocks: z.array(noteBlockInput).max(100).optional(),
  status: grammarStatus.optional(),
  sortOrder: z.number().int().min(0).max(100000).optional(),
}).refine((value) => Object.values(value).some((field) => field !== undefined), 'Provide at least one field to update');

export const createGrammarItemInput = z.strictObject({
  prompt: z.string().trim().min(1).max(2000),
  answer: z.string().trim().min(1).max(2000),
  position: z.number().int().min(0).max(100000).optional(),
});

export const updateGrammarItemInput = z.strictObject({
  prompt: z.string().trim().min(1).max(2000).optional(),
  answer: z.string().trim().min(1).max(2000).optional(),
  position: z.number().int().min(0).max(100000).optional(),
}).refine((value) => Object.values(value).some((field) => field !== undefined), 'Provide at least one field to update');

export const bulkImportItem = z.strictObject({
  q: z.string().trim().min(1).max(2000).optional(),
  a: z.string().trim().min(1).max(2000).optional(),
  prompt: z.string().trim().min(1).max(2000).optional(),
  answer: z.string().trim().min(1).max(2000).optional(),
}).refine((value) => Boolean((value.prompt ?? value.q) && (value.answer ?? value.a)), 'Each item requires q/prompt and a/answer');

export const bulkImportGrammarItemsInput = z.strictObject({
  items: z.array(bulkImportItem).min(1).max(500),
  skipDuplicates: z.boolean().default(true),
});

export type GrammarNoteBlock = z.infer<typeof noteBlockInput>;
export type GrammarAdminListQuery = z.infer<typeof grammarAdminListQuery>;
export type CreateGrammarTopicInput = z.infer<typeof createGrammarTopicInput>;
export type UpdateGrammarTopicInput = z.infer<typeof updateGrammarTopicInput>;
export type CreateGrammarItemInput = z.infer<typeof createGrammarItemInput>;
export type UpdateGrammarItemInput = z.infer<typeof updateGrammarItemInput>;
export type BulkImportGrammarItemsInput = z.infer<typeof bulkImportGrammarItemsInput>;
