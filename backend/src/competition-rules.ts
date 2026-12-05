import { z } from 'zod';
import { contentText, id } from './workflow-contracts';

export const dayMs = 86_400_000;
export { yangonDay } from './yangon-day';
export const midnight = (day: string) => new Date(day + 'T00:00:00+06:30');
export function weekStart(day: string) {
  const weekday = new Date(day + 'T00:00:00Z').getUTCDay();
  return new Date(midnight(day).getTime() - ((weekday + 6) % 7) * dayMs);
}

const day = z.iso.date().refine((value) => value >= '2020-01-01' && value <= '2100-12-31');
const thresholds = z.array(z.number().int().min(0).max(5000)).length(5)
  .refine((values) => values.every((value, index) => index === 0 || values[index - 1]! < value), 'Use ascending thresholds');
export const seasonInput = z.strictObject({
  name: contentText(100), startDay: day, endDayExclusive: day,
  initialRating: z.number().int().min(100).max(3000).default(1000),
  kFactor: z.number().int().min(1).max(64).default(24),
  leagues: thresholds.default([900, 1100, 1300, 1500, 1700]),
}).refine((input) => input.endDayExclusive > input.startDay, 'End after the opening day');
export const scoringRules = z.strictObject({
  correct: z.number().int().min(1).max(10), incorrect: z.number().int().min(-10).max(0),
  unanswered: z.number().int().min(-10).max(0),
});
const localTime = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const timeMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
export const eventInput = z.strictObject({
  seasonId: id, subjectId: id, title: contentText(120), day,
  revisionIds: z.array(id).min(1).max(50).refine((ids) => new Set(ids).size === ids.length, 'Choose each revision once'),
  durationMinutes: z.number().int().min(1).max(120).default(20),
  capacity: z.number().int().min(2).max(1000).default(100),
  minimumCompletedPractice: z.number().int().min(0).max(100).default(0),
  scoring: scoringRules.default({ correct: 1, incorrect: 0, unanswered: 0 }),
  dailyStart: localTime.optional(),
  window: z.strictObject({ opens: localTime, closes: localTime, entryCloses: localTime.optional() }).optional(),
}).refine(({ window, durationMinutes }) => !window || timeMinutes(window.closes) - timeMinutes(window.opens) >= durationMinutes,
  { path: ['window'], message: 'Set a same-day opening and closing time with room for a full sitting' })
  .refine(({ window, dailyStart, durationMinutes }) => !dailyStart ||
    (!window && timeMinutes(dailyStart) + durationMinutes <= 24 * 60),
  { path: ['dailyStart'], message: 'Set a daily opening time with room for a full sitting before midnight' })
  .refine(({ window }) => !window?.entryCloses ||
    (timeMinutes(window.entryCloses) > timeMinutes(window.opens) && timeMinutes(window.entryCloses) <= timeMinutes(window.closes)),
  { path: ['window'], message: 'Set a last entry time after opening and on or before closing' });
export const reasonInput = z.strictObject({ reason: contentText(500) });
const numberQuery = (min: number, max: number, fallback: number) =>
  z.string().regex(/^\d{1,6}$/).transform(Number).pipe(z.number().int().min(min).max(max)).default(fallback);
export const rankingQuery = z.strictObject({
  eventId: id.optional(), seasonId: id.optional(), day: day.optional(), limit: numberQuery(1, 100, 10),
  offset: numberQuery(0, 5000, 0), near: z.enum(['true', 'false']).optional(),
});
export const meQuery = rankingQuery.extend({ type: z.enum(['daily', 'weekly', 'elo']) });
export const listQuery = z.strictObject({ offset: numberQuery(0, 5000, 0), seasonId: id.optional() });
export type EventInput = z.infer<typeof eventInput>;
export type RankingQuery = z.infer<typeof rankingQuery>;

export function expectedScore(a: number, b: number) {
  return 1 / (1 + 10 ** ((b - a) / 400));
}

export function eloDelta(a: number, b: number, result: number, k: number) {
  const exact = k * ((result + 1) / 2 - expectedScore(a, b));
  return Math.sign(exact) * Math.round(Math.abs(exact)) || 0;
}

const names = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Master'];
export function leagueTable(cutoffs: number[]) {
  return names.map((name, index) => ({ name, minimum: cutoffs[index - 1] ?? null }));
}

export function leagueFor(rating: number, cutoffs: number[]) {
  const index = cutoffs.filter((minimum) => rating >= minimum).length;
  const next = cutoffs[index] ?? null;
  return { name: names[index]!, tier: index + 1, minimum: cutoffs[index - 1] ?? null,
    next: names[index + 1] ?? null, nextMinimum: next,
    pointsToNext: next === null ? 0 : next - rating };
}

export function pairPlayers<T extends { userId: string; rating: number }>(players: T[], recentlyPaired: ReadonlySet<string>) {
  const pool = [...players].sort((a, b) => b.rating - a.rating || a.userId.localeCompare(b.userId));
  const pairs: { a: T; b: T; repeated: boolean }[] = [];
  while (pool.length > 1) {
    const a = pool.shift()!;
    const alternative = pool.slice(0, 4).findIndex((b) => !recentlyPaired.has(pairKey(a.userId, b.userId)));
    const [b] = pool.splice(Math.max(0, alternative), 1);
    pairs.push({ a, b: b!, repeated: recentlyPaired.has(pairKey(a.userId, b!.userId)) });
  }
  return pairs;
}

export const pairKey = (a: string, b: string) => a < b ? a + ':' + b : b + ':' + a;
export function peerOutcome(a: { score: number; correctCount: number }, b: { score: number; correctCount: number }) {
  return Math.sign(a.score - b.score || a.correctCount - b.correctCount);
}
