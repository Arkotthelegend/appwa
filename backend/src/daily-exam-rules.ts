import { CurriculumSubject, DailyExamOccurrenceStatus, QuestionType, SchoolGrade } from '@prisma/client';
import { z } from 'zod';
import { COMMON_CURRICULUM_SUBJECTS, SCHOOL_GRADES } from './curriculum';
import { yangonDay } from './yangon-day';
import { contentText, version } from './workflow-contracts';

export const DAILY_EXAM_SLOTS = [
  'MYANMAR',
  'ENGLISH',
  'MATHEMATICS',
  'PHYSICS',
  'CHEMISTRY',
  'ELECTIVE',
] as const;

export const DAILY_EXAM_SUBMIT_GRACE_MS = 45_000;
export const DAILY_EXAM_FINALIZE_BUFFER_MS = 15_000;
export const DAILY_EXAM_LEADERBOARD_RELEASE_MINUTE = 21 * 60;

export type DailyExamSlot = (typeof DAILY_EXAM_SLOTS)[number];

export type DailyExamScheduleConfig = {
  startMinuteOfDay: number;
  entryWindowSeconds: number;
  durationSeconds: number;
};

export type DailyExamCheckpointLabel =
  | 'MIDNIGHT_SWEEP'
  | 'PREWARM'
  | 'RETRY_BEFORE_OPEN'
  | 'FINALIZE'
  | 'LEADERBOARD_RELEASE';

export type DailyExamCheckpoint = {
  at: Date;
  label: DailyExamCheckpointLabel;
  eventDate: string;
};

export const DEFAULT_DAILY_EXAM_CONFIG = {
  id: 'default',
  version: 1,
  enabled: true,
  timezone: 'Asia/Yangon',
  startMinuteOfDay: 18 * 60,
  entryWindowSeconds: 300,
  durationSeconds: 60,
  questionCount: 18,
  questionType: 'SINGLE_CHOICE' as QuestionType,
  correctPoints: 1,
  incorrectPoints: 0,
  unansweredPoints: 0,
  maximumAttemptsPerDay: 1,
};

const dayPattern = z.iso.date().refine((value) => value >= '2020-01-01' && value <= '2100-12-31');
const localTimePattern = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);

export const subjectAllocationInput = z.strictObject({
  MYANMAR: z.number().int().min(0).max(50),
  ENGLISH: z.number().int().min(0).max(50),
  MATHEMATICS: z.number().int().min(0).max(50),
  PHYSICS: z.number().int().min(0).max(50),
  CHEMISTRY: z.number().int().min(0).max(50),
  ELECTIVE: z.number().int().min(0).max(50),
});

function allocationSum(allocation: SubjectAllocationMap): number {
  return DAILY_EXAM_SLOTS.reduce((sum, slot) => sum + (allocation[slot] ?? 0), 0);
}

export const dailyExamConfigInput = z.strictObject({
  version,
  enabled: z.boolean(),
  startTime: localTimePattern,
  entryWindowSeconds: z.number().int().min(60).max(3600),
  durationSeconds: z.number().int().min(60).max(3600),
  questionCount: z.number().int().min(6).max(50),
  subjectAllocation: subjectAllocationInput.nullable().optional(),
  correctPoints: z.number().int().min(1).max(10).default(1),
  incorrectPoints: z.number().int().min(-10).max(0).default(0),
  unansweredPoints: z.number().int().min(-10).max(0).default(0),
}).refine(
  ({ startTime, entryWindowSeconds, durationSeconds }) => {
    const startSec = parseMinuteOfDay(startTime) * 60;
    return startSec + entryWindowSeconds + durationSeconds <= 86400;
  },
  { path: ['startTime'], message: 'Daily Exam window and duration must finish within the same Myanmar calendar day' },
).superRefine(({ questionCount, subjectAllocation }, ctx) => {
  if (subjectAllocation && allocationSum(subjectAllocation) !== questionCount) {
    ctx.addIssue({
      code: 'custom',
      path: ['subjectAllocation'],
      message: 'Custom subject allocation counts must sum exactly to questionCount',
    });
  }
});

export const dailyExamPreviewInput = z.strictObject({
  startTime: localTimePattern,
  entryWindowSeconds: z.number().int().min(60).max(3600),
  durationSeconds: z.number().int().min(60).max(3600),
  questionCount: z.number().int().min(6).max(50),
  subjectAllocation: subjectAllocationInput.nullable().optional(),
  eventDate: dayPattern.optional(),
}).refine(
  ({ startTime, entryWindowSeconds, durationSeconds }) => {
    const startSec = parseMinuteOfDay(startTime) * 60;
    return startSec + entryWindowSeconds + durationSeconds <= 86400;
  },
  { path: ['startTime'], message: 'Daily Exam window and duration must finish within the same Myanmar calendar day' },
).superRefine(({ questionCount, subjectAllocation }, ctx) => {
  if (subjectAllocation && allocationSum(subjectAllocation) !== questionCount) {
    ctx.addIssue({
      code: 'custom',
      path: ['subjectAllocation'],
      message: 'Custom subject allocation counts must sum exactly to questionCount',
    });
  }
});

const numberQuery = (min: number, max: number, fallback: number) =>
  z.string().regex(/^\d{1,6}$/).transform(Number).pipe(z.number().int().min(min).max(max)).default(fallback);

export const dailyExamLeaderboardQuery = z.strictObject({
  day: dayPattern.optional(),
  grade: z.enum(SCHOOL_GRADES).optional(),
  limit: numberQuery(1, 100, 10),
  offset: numberQuery(0, 5000, 0),
  near: z.enum(['true', 'false']).optional(),
});

export const dailyExamHistoryQuery = z.strictObject({
  limit: numberQuery(1, 50, 20),
  offset: numberQuery(0, 5000, 0),
});

export const dailyExamResultQuery = z.strictObject({
  day: dayPattern.optional(),
});

export const dailyExamCancelInput = z.strictObject({
  reason: contentText(500),
});

export const dailyExamInvalidateInput = z.strictObject({
  reason: contentText(500),
});

export const dailyExamReadinessQuery = z.strictObject({
  questionCount: numberQuery(6, 50, 18),
  day: dayPattern.optional(),
});

export type DailyExamConfigInput = z.infer<typeof dailyExamConfigInput>;
export type DailyExamPreviewInput = z.infer<typeof dailyExamPreviewInput>;
export type DailyExamLeaderboardQuery = z.infer<typeof dailyExamLeaderboardQuery>;

export function parseMinuteOfDay(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h! * 60 + m!;
}

export function formatMinuteOfDay(minuteOfDay: number): string {
  const h = Math.floor(minuteOfDay / 60).toString().padStart(2, '0');
  const m = (minuteOfDay % 60).toString().padStart(2, '0');
  return `${h}:${m}`;
}

export function nextYangonDate(eventDate: string, days = 1): string {
  const utc = new Date(`${eventDate}T00:00:00Z`);
  utc.setUTCDate(utc.getUTCDate() + days);
  return utc.toISOString().slice(0, 10);
}

export function yangonWindowForDate(
  eventDate: string,
  startMinuteOfDay: number,
  entryWindowSeconds: number,
  durationSeconds: number,
) {
  const midnightUtcMs = Date.parse(`${eventDate}T00:00:00+06:30`);
  const startsAt = new Date(midnightUtcMs + startMinuteOfDay * 60_000);
  const entryClosesAt = new Date(startsAt.getTime() + entryWindowSeconds * 1000);
  const endsAt = new Date(entryClosesAt.getTime() + durationSeconds * 1000);
  return { startsAt, entryClosesAt, endsAt };
}

export function dailyLeaderboardReleasesAt(eventDate: string, endsAt?: Date | null): Date {
  const ninePmMs = Date.parse(`${eventDate}T00:00:00+06:30`) + DAILY_EXAM_LEADERBOARD_RELEASE_MINUTE * 60_000;
  if (endsAt && endsAt.getTime() + DAILY_EXAM_SUBMIT_GRACE_MS > ninePmMs) {
    return new Date(endsAt.getTime() + DAILY_EXAM_SUBMIT_GRACE_MS);
  }
  return new Date(ninePmMs);
}

export function isDailyLeaderboardReleased(eventDate: string, now: Date, endsAt?: Date | null): boolean {
  return now.getTime() >= dailyLeaderboardReleasesAt(eventDate, endsAt).getTime();
}

export function resolveDefaultLeaderboardDates(
  now: Date,
  startMinuteOfDay: number,
): { preferredDate: string; fallbackDate: string } {
  const today = yangonDay(now);
  const todayStartsAtMs = Date.parse(`${today}T00:00:00+06:30`) + startMinuteOfDay * 60_000;
  if (now.getTime() < todayStartsAtMs) {
    return { preferredDate: nextYangonDate(today, -1), fallbackDate: today };
  }
  return { preferredDate: today, fallbackDate: today };
}

export type SubjectAllocationMap = Record<DailyExamSlot, number>;

export function computeSubjectAllocation(questionCount: number, eventDate: string): SubjectAllocationMap {
  if (!Number.isInteger(questionCount) || questionCount < 6 || questionCount > 50) {
    throw new Error(`Invalid questionCount: ${questionCount}`);
  }
  const base = Math.floor(questionCount / 6);
  const remainder = questionCount % 6;
  const epochDays = Math.floor(Date.parse(`${eventDate}T00:00:00Z`) / 86_400_000);
  const offset = ((epochDays % 6) + 6) % 6;

  const allocation: SubjectAllocationMap = {
    MYANMAR: base,
    ENGLISH: base,
    MATHEMATICS: base,
    PHYSICS: base,
    CHEMISTRY: base,
    ELECTIVE: base,
  };

  for (let i = 0; i < remainder; i++) {
    const slot = DAILY_EXAM_SLOTS[(offset + i) % 6]!;
    allocation[slot] += 1;
  }

  return allocation;
}

export function parseCustomSubjectAllocation(
  raw: unknown,
  expectedCount?: number,
): SubjectAllocationMap | null {
  if (!raw || typeof raw !== 'object') return null;
  const parsed = subjectAllocationInput.safeParse(raw);
  if (!parsed.success) return null;
  if (expectedCount !== undefined && allocationSum(parsed.data) !== expectedCount) return null;
  return parsed.data;
}

export function resolveSubjectAllocation(
  questionCount: number,
  eventDate: string,
  customAllocation?: unknown,
): SubjectAllocationMap {
  return parseCustomSubjectAllocation(customAllocation, questionCount) ?? computeSubjectAllocation(questionCount, eventDate);
}

export function slotSequenceFromAllocation(allocation: SubjectAllocationMap): DailyExamSlot[] {
  const slots: DailyExamSlot[] = [];
  for (const slot of DAILY_EXAM_SLOTS) {
    const count = allocation[slot] ?? 0;
    for (let i = 0; i < count; i++) {
      slots.push(slot);
    }
  }
  return slots;
}

export function requiredPerCurriculumSubject(allocation: SubjectAllocationMap): Record<CurriculumSubject, number> {
  return {
    MYANMAR: allocation.MYANMAR,
    ENGLISH: allocation.ENGLISH,
    MATHEMATICS: allocation.MATHEMATICS,
    PHYSICS: allocation.PHYSICS,
    CHEMISTRY: allocation.CHEMISTRY,
    BIOLOGY: allocation.ELECTIVE,
    ECONOMICS: allocation.ELECTIVE,
  };
}

export function effectiveOccurrenceStatus(
  occurrence: {
    status: DailyExamOccurrenceStatus;
    startsAt: Date;
    entryClosesAt: Date;
    endsAt: Date;
  },
  now: Date,
): DailyExamOccurrenceStatus {
  if (
    occurrence.status === 'CANCELLED' ||
    occurrence.status === 'UNAVAILABLE' ||
    occurrence.status === 'COMPLETED' ||
    occurrence.status === 'PREPARING'
  ) {
    return occurrence.status;
  }
  const nowMs = now.getTime();
  if (nowMs < occurrence.startsAt.getTime()) return 'SCHEDULED';
  if (nowMs < occurrence.entryClosesAt.getTime()) return 'OPEN';
  if (nowMs < occurrence.endsAt.getTime()) return 'ENTRY_CLOSED';
  return 'FINALIZING';
}

export function isCommonSubject(subject: CurriculumSubject): boolean {
  return (COMMON_CURRICULUM_SUBJECTS as readonly string[]).includes(subject);
}

export function gradeLabelEn(grade: SchoolGrade): string {
  return grade === 'G10' ? 'Grade 10' : grade === 'G11' ? 'Grade 11' : 'Grade 12';
}

export function resolveEffectiveConfigDate(
  now: Date,
  existingTodayStatus: DailyExamOccurrenceStatus | null,
  startMinuteOfDay: number,
): string {
  const today = yangonDay(now);
  if (
    existingTodayStatus === 'SCHEDULED' ||
    existingTodayStatus === 'OPEN' ||
    existingTodayStatus === 'ENTRY_CLOSED' ||
    existingTodayStatus === 'FINALIZING' ||
    existingTodayStatus === 'COMPLETED' ||
    existingTodayStatus === 'CANCELLED'
  ) {
    return nextYangonDate(today, 1);
  }
  const todayStartMs = Date.parse(`${today}T00:00:00+06:30`) + startMinuteOfDay * 60_000;
  return now.getTime() < todayStartMs ? today : nextYangonDate(today, 1);
}

const CHECKPOINT_DEDUPE_WINDOW_MS = 60_000;

function deduplicateCheckpoints(checkpoints: DailyExamCheckpoint[]): DailyExamCheckpoint[] {
  const sorted = [...checkpoints].sort((a, b) => a.at.getTime() - b.at.getTime());
  const result: DailyExamCheckpoint[] = [];
  for (const cp of sorted) {
    const prev = result[result.length - 1];
    if (prev && cp.at.getTime() - prev.at.getTime() <= CHECKPOINT_DEDUPE_WINDOW_MS) {
      if (cp.label === 'FINALIZE') {
        result[result.length - 1] = cp;
      }
      continue;
    }
    result.push(cp);
  }
  return result;
}

export function dailyExamCheckpointsForDate(
  eventDate: string,
  config: DailyExamScheduleConfig,
): DailyExamCheckpoint[] {
  const midnightMs = Date.parse(`${eventDate}T00:00:00+06:30`);
  const window = yangonWindowForDate(
    eventDate,
    config.startMinuteOfDay,
    config.entryWindowSeconds,
    config.durationSeconds,
  );
  const finalizeAt = new Date(
    window.endsAt.getTime() + DAILY_EXAM_SUBMIT_GRACE_MS + DAILY_EXAM_FINALIZE_BUFFER_MS,
  );
  const releaseAt = dailyLeaderboardReleasesAt(eventDate, window.endsAt);

  const candidates: DailyExamCheckpoint[] = [
    { at: new Date(midnightMs + 5 * 60_000), label: 'MIDNIGHT_SWEEP', eventDate },
    { at: new Date(window.startsAt.getTime() - 20 * 60_000), label: 'PREWARM', eventDate },
    { at: new Date(window.startsAt.getTime() - 5 * 60_000), label: 'RETRY_BEFORE_OPEN', eventDate },
    { at: finalizeAt, label: 'FINALIZE', eventDate },
  ];

  if (releaseAt.getTime() > finalizeAt.getTime() + CHECKPOINT_DEDUPE_WINDOW_MS) {
    candidates.push({ at: releaseAt, label: 'LEADERBOARD_RELEASE', eventDate });
  }

  return deduplicateCheckpoints(candidates);
}

export function nextDailyExamCheckpoint(
  after: Date,
  config: DailyExamScheduleConfig,
): DailyExamCheckpoint {
  const afterMs = after.getTime();
  const today = yangonDay(after);
  const tomorrow = nextYangonDate(today, 1);

  const combined = deduplicateCheckpoints([
    ...dailyExamCheckpointsForDate(today, config),
    ...dailyExamCheckpointsForDate(tomorrow, config),
  ]);
  const next = combined.find((cp) => cp.at.getTime() > afterMs);
  if (next) return next;

  const dayAfter = nextYangonDate(today, 2);
  return dailyExamCheckpointsForDate(dayAfter, config)[0]!;
}
