import { z } from 'zod';
import { id } from './workflow-contracts';

export const packSize = 60;
export const packId = z.string().max(57).regex(/^p?[st]\.[0-9a-f-]{36}\.\d{1,7}(?:\.(?:EASY|MEDIUM|HARD))?\.v2$/)
  .refine((value) => id.safeParse(value.split('.')[1]).success);
export const cursorInput = z.string().min(1).max(5600);
export const catalogQuery = z.strictObject({
  after: packId.optional(), q: z.string().trim().min(1).max(120).optional(),
  difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']).optional(),
});
export const changesQuery = z.strictObject({ packId, cursor: cursorInput });
export const syncQuery = z.strictObject({ cursor: cursorInput.optional() });
export const chunkQuery = z.strictObject({
  version: z.string().regex(/^[0-9a-f]{64}$/),
  revisions: z.string().max(749).transform((value) => value.split(','))
    .pipe(z.array(id).min(1).max(20).refine((ids) => new Set(ids).size === ids.length)),
});

const timestamp = z.iso.datetime().refine((value) => value >= '2000-01-01T00:00:00Z', 'Invalid event date');
const options = z.array(id).min(1).max(8).refine((ids) => new Set(ids).size === ids.length);
const sessionItem = z.strictObject({ itemId: id, revisionId: id });
const start = z.strictObject({
  type: z.literal('PRACTICE_START'), eventId: id, sessionId: id, subjectId: id, startedAt: timestamp,
  accessToken: cursorInput.optional(), questionPermit: cursorInput.optional(),
  items: z.array(sessionItem).min(1).max(50).refine((items) =>
    new Set(items.map(({ itemId }) => itemId)).size === items.length &&
    new Set(items.map(({ revisionId }) => revisionId)).size === items.length),
});
const answer = z.strictObject({
  type: z.literal('PRACTICE_ANSWER'), eventId: id, sessionId: id, itemId: id, optionIds: options, answeredAt: timestamp,
});
const complete = z.strictObject({ type: z.literal('PRACTICE_COMPLETE'), eventId: id, sessionId: id, completedAt: timestamp });
const bookmark = z.strictObject({ type: z.literal('BOOKMARK_SET'), eventId: id, questionId: id, bookmarked: z.boolean() });
export const eventInput = z.discriminatedUnion('type', [start, answer, complete, bookmark]);
// Validate the envelope once and each event separately so a malformed event cannot acknowledge its neighbors.
export const eventsInput = z.strictObject({ events: z.array(z.record(z.string(), z.unknown())).min(1).max(20) });
export type SyncEvent = z.infer<typeof eventInput>;
