import { describe, expect, it } from 'vitest';
import {
  DAILY_EXAM_FINALIZE_BUFFER_MS,
  DAILY_EXAM_SLOTS,
  DAILY_EXAM_SUBMIT_GRACE_MS,
  computeSubjectAllocation,
  dailyExamCheckpointsForDate,
  dailyExamConfigInput,
  dailyExamPreviewInput,
  dailyLeaderboardReleasesAt,
  effectiveOccurrenceStatus,
  isDailyLeaderboardReleased,
  nextDailyExamCheckpoint,
  requiredPerCurriculumSubject,
  resolveDefaultLeaderboardDates,
  resolveEffectiveConfigDate,
  resolveSubjectAllocation,
  yangonWindowForDate,
} from '../src/daily-exam-rules';

describe('daily exam rules and allocation', () => {
  it('distributes multiples of 6 equally across all 6 subjects', () => {
    for (const count of [6, 12, 18, 24, 30, 36, 42, 48]) {
      const alloc = computeSubjectAllocation(count, '2026-12-08');
      for (const slot of DAILY_EXAM_SLOTS) {
        expect(alloc[slot]).toBe(count / 6);
      }
      const req = requiredPerCurriculumSubject(alloc);
      expect(req.BIOLOGY).toBe(req.ECONOMICS);
      expect(req.BIOLOGY).toBe(count / 6);
    }
  });

  it('uses balanced allocation with daily rotation for non-multiples of 6', () => {
    for (let count = 6; count <= 50; count++) {
      const alloc = computeSubjectAllocation(count, '2026-12-08');
      const values = Object.values(alloc);
      const sum = values.reduce((a, b) => a + b, 0);
      expect(sum).toBe(count);
      expect(Math.min(...values)).toBe(Math.floor(count / 6));
      expect(Math.max(...values) - Math.min(...values)).toBeLessThanOrEqual(1);
    }

    // Verify day rotation changes which slot gets the extra question on consecutive days.
    const day1 = computeSubjectAllocation(19, '2026-12-08');
    const day2 = computeSubjectAllocation(19, '2026-12-09');
    const extraSlot1 = DAILY_EXAM_SLOTS.find((slot) => day1[slot] === 4);
    const extraSlot2 = DAILY_EXAM_SLOTS.find((slot) => day2[slot] === 4);
    expect(extraSlot1).toBeDefined();
    expect(extraSlot2).toBeDefined();
    expect(extraSlot1).not.toBe(extraSlot2);
  });

  it('computes Yangon calendar windows and effective status boundaries accurately', () => {
    const win = yangonWindowForDate('2026-12-08', 18 * 60, 300, 60);
    expect(win.startsAt.toISOString()).toBe('2026-12-08T11:30:00.000Z'); // 18:00:00 +06:30
    expect(win.entryClosesAt.toISOString()).toBe('2026-12-08T11:35:00.000Z'); // 18:05:00 +06:30
    expect(win.endsAt.toISOString()).toBe('2026-12-08T11:36:00.000Z'); // 18:06:00 +06:30

    const occ = { status: 'SCHEDULED' as const, ...win };
    expect(effectiveOccurrenceStatus(occ, new Date('2026-12-08T17:59:59+06:30'))).toBe('SCHEDULED');
    expect(effectiveOccurrenceStatus(occ, new Date('2026-12-08T18:00:00+06:30'))).toBe('OPEN');
    expect(effectiveOccurrenceStatus(occ, new Date('2026-12-08T18:04:59+06:30'))).toBe('OPEN');
    expect(effectiveOccurrenceStatus(occ, new Date('2026-12-08T18:05:00+06:30'))).toBe('ENTRY_CLOSED');
    expect(effectiveOccurrenceStatus(occ, new Date('2026-12-08T18:05:59+06:30'))).toBe('ENTRY_CLOSED');
    expect(effectiveOccurrenceStatus(occ, new Date('2026-12-08T18:06:00+06:30'))).toBe('FINALIZING');
  });

  it('validates configuration bounds and same-day completion', () => {
    expect(
      dailyExamConfigInput.parse({
        version: 1,
        enabled: true,
        startTime: '18:00',
        entryWindowSeconds: 300,
        durationSeconds: 60,
        questionCount: 18,
      }),
    ).toBeDefined();

    // Zero / negative / out-of-range
    expect(() =>
      dailyExamConfigInput.parse({
        version: 1,
        enabled: true,
        startTime: '18:00',
        entryWindowSeconds: 0,
        durationSeconds: 60,
        questionCount: 18,
      }),
    ).toThrow();
    expect(() =>
      dailyExamConfigInput.parse({
        version: 1,
        enabled: true,
        startTime: '18:00',
        entryWindowSeconds: 300,
        durationSeconds: 60,
        questionCount: 5,
      }),
    ).toThrow();
    // Crosses Myanmar midnight (23:55 + 5m + 60s > 24:00)
    expect(() =>
      dailyExamConfigInput.parse({
        version: 1,
        enabled: true,
        startTime: '23:55',
        entryWindowSeconds: 300,
        durationSeconds: 60,
        questionCount: 18,
      }),
    ).toThrow();
  });

  it('resolves effective date for config changes without altering frozen occurrences', () => {
    const beforeOpen = new Date('2026-12-08T17:00:00+06:30');
    expect(resolveEffectiveConfigDate(beforeOpen, null, 18 * 60)).toBe('2026-12-08');
    expect(resolveEffectiveConfigDate(beforeOpen, 'UNAVAILABLE', 18 * 60)).toBe('2026-12-08');
    expect(resolveEffectiveConfigDate(beforeOpen, 'SCHEDULED', 18 * 60)).toBe('2026-12-09');
    const afterOpen = new Date('2026-12-08T18:01:00+06:30');
    expect(resolveEffectiveConfigDate(afterOpen, null, 18 * 60)).toBe('2026-12-09');
  });

  it('releases the Daily Leaderboard at 9:00 PM Asia/Yangon with late-exam safety fallback', () => {
    const win = yangonWindowForDate('2026-12-08', 18 * 60, 300, 60);
    const release = dailyLeaderboardReleasesAt('2026-12-08', win.endsAt);
    expect(release.toISOString()).toBe('2026-12-08T14:30:00.000Z'); // 21:00:00 +06:30
    expect(isDailyLeaderboardReleased('2026-12-08', new Date('2026-12-08T18:01:00+06:30'), win.endsAt)).toBe(false);
    expect(isDailyLeaderboardReleased('2026-12-08', new Date('2026-12-08T20:59:59+06:30'), win.endsAt)).toBe(false);
    expect(isDailyLeaderboardReleased('2026-12-08', new Date('2026-12-08T21:00:00+06:30'), win.endsAt)).toBe(true);

    const lateEndsAt = new Date('2026-12-08T21:10:00+06:30');
    const lateRelease = dailyLeaderboardReleasesAt('2026-12-08', lateEndsAt);
    expect(lateRelease.getTime()).toBe(lateEndsAt.getTime() + DAILY_EXAM_SUBMIT_GRACE_MS);
    expect(isDailyLeaderboardReleased('2026-12-08', new Date('2026-12-08T21:10:30+06:30'), lateEndsAt)).toBe(false);
    expect(isDailyLeaderboardReleased('2026-12-08', new Date('2026-12-08T21:10:45+06:30'), lateEndsAt)).toBe(true);
  });

  it('keeps the previous day as default leaderboard until today Daily Exam opens', () => {
    expect(resolveDefaultLeaderboardDates(new Date('2026-12-09T00:00:00+06:30'), 18 * 60)).toEqual({
      preferredDate: '2026-12-08',
      fallbackDate: '2026-12-09',
    });
    expect(resolveDefaultLeaderboardDates(new Date('2026-12-09T17:59:59+06:30'), 18 * 60)).toEqual({
      preferredDate: '2026-12-08',
      fallbackDate: '2026-12-09',
    });
    expect(resolveDefaultLeaderboardDates(new Date('2026-12-09T18:00:00+06:30'), 18 * 60)).toEqual({
      preferredDate: '2026-12-09',
      fallbackDate: '2026-12-09',
    });
  });

  it('supports custom per-subject allocation (including 0 to skip) and rejects mismatched sums', () => {
    const custom = {
      MYANMAR: 0,
      ENGLISH: 5,
      MATHEMATICS: 5,
      PHYSICS: 4,
      CHEMISTRY: 2,
      ELECTIVE: 2,
    };
    expect(resolveSubjectAllocation(18, '2026-12-31', custom)).toEqual(custom);
    expect(resolveSubjectAllocation(18, '2026-12-31', null)).toEqual(computeSubjectAllocation(18, '2026-12-31'));

    expect(
      dailyExamConfigInput.parse({
        version: 1,
        enabled: true,
        startTime: '18:00',
        entryWindowSeconds: 300,
        durationSeconds: 60,
        questionCount: 18,
        subjectAllocation: custom,
      }).subjectAllocation,
    ).toEqual(custom);

    expect(
      dailyExamPreviewInput.parse({
        startTime: '18:00',
        entryWindowSeconds: 300,
        durationSeconds: 60,
        questionCount: 18,
        subjectAllocation: custom,
      }).subjectAllocation,
    ).toEqual(custom);

    // Mismatched sum (17 != 18) must fail validation.
    expect(() =>
      dailyExamConfigInput.parse({
        version: 1,
        enabled: true,
        startTime: '18:00',
        entryWindowSeconds: 300,
        durationSeconds: 60,
        questionCount: 18,
        subjectAllocation: { ...custom, ENGLISH: 4 },
      }),
    ).toThrow();
    expect(() =>
      dailyExamPreviewInput.parse({
        startTime: '18:00',
        entryWindowSeconds: 300,
        durationSeconds: 60,
        questionCount: 18,
        subjectAllocation: { ...custom, PHYSICS: 3 },
      }),
    ).toThrow();
  });

  it('computes default Yangon scheduler checkpoints and rolls over to next day midnight sweep', () => {
    const defaultCfg = { startMinuteOfDay: 18 * 60, entryWindowSeconds: 300, durationSeconds: 60 };
    const checkpoints = dailyExamCheckpointsForDate('2027-01-02', defaultCfg);
    expect(checkpoints.map((cp) => ({ label: cp.label, iso: cp.at.toISOString() }))).toEqual([
      { label: 'MIDNIGHT_SWEEP', iso: new Date('2027-01-02T00:05:00+06:30').toISOString() },
      { label: 'PREWARM', iso: new Date('2027-01-02T17:40:00+06:30').toISOString() },
      { label: 'RETRY_BEFORE_OPEN', iso: new Date('2027-01-02T17:55:00+06:30').toISOString() },
      {
        label: 'FINALIZE',
        iso: new Date(
          Date.parse('2027-01-02T18:06:00+06:30') + DAILY_EXAM_SUBMIT_GRACE_MS + DAILY_EXAM_FINALIZE_BUFFER_MS,
        ).toISOString(),
      },
      { label: 'LEADERBOARD_RELEASE', iso: new Date('2027-01-02T21:00:00+06:30').toISOString() },
    ]);

    expect(nextDailyExamCheckpoint(new Date('2027-01-02T21:00:00+06:30'), defaultCfg)).toEqual({
      label: 'MIDNIGHT_SWEEP',
      eventDate: '2027-01-03',
      at: new Date('2027-01-03T00:05:00+06:30'),
    });
  });

  it('computes checkpoints for custom, early, and late start times without duplicates', () => {
    const custom20 = { startMinuteOfDay: 20 * 60, entryWindowSeconds: 300, durationSeconds: 60 };
    expect(dailyExamCheckpointsForDate('2027-01-02', custom20).map((cp) => [cp.label, cp.at.toISOString()])).toEqual([
      ['MIDNIGHT_SWEEP', new Date('2027-01-02T00:05:00+06:30').toISOString()],
      ['PREWARM', new Date('2027-01-02T19:40:00+06:30').toISOString()],
      ['RETRY_BEFORE_OPEN', new Date('2027-01-02T19:55:00+06:30').toISOString()],
      ['FINALIZE', new Date('2027-01-02T20:07:00+06:30').toISOString()],
      ['LEADERBOARD_RELEASE', new Date('2027-01-02T21:00:00+06:30').toISOString()],
    ]);

    // Early start (00:10): PREWARM is previous day 23:50, and 00:05 RETRY_BEFORE_OPEN deduplicates with MIDNIGHT_SWEEP
    const early = { startMinuteOfDay: 10, entryWindowSeconds: 300, durationSeconds: 60 };
    expect(dailyExamCheckpointsForDate('2027-01-02', early).map((cp) => [cp.label, cp.at.toISOString()])).toEqual([
      ['PREWARM', new Date('2027-01-01T23:50:00+06:30').toISOString()],
      ['MIDNIGHT_SWEEP', new Date('2027-01-02T00:05:00+06:30').toISOString()],
      ['FINALIZE', new Date('2027-01-02T00:17:00+06:30').toISOString()],
      ['LEADERBOARD_RELEASE', new Date('2027-01-02T21:00:00+06:30').toISOString()],
    ]);
    expect(nextDailyExamCheckpoint(new Date('2027-01-02T21:00:00+06:30'), early)).toEqual({
      label: 'PREWARM',
      eventDate: '2027-01-03',
      at: new Date('2027-01-02T23:50:00+06:30'),
    });

    // Late start (21:30): LEADERBOARD_RELEASE does not duplicate FINALIZE
    const late = { startMinuteOfDay: 21 * 60 + 30, entryWindowSeconds: 300, durationSeconds: 60 };
    const lateCheckpoints = dailyExamCheckpointsForDate('2027-01-02', late);
    expect(lateCheckpoints.map((cp) => [cp.label, cp.at.toISOString()])).toEqual([
      ['MIDNIGHT_SWEEP', new Date('2027-01-02T00:05:00+06:30').toISOString()],
      ['PREWARM', new Date('2027-01-02T21:10:00+06:30').toISOString()],
      ['RETRY_BEFORE_OPEN', new Date('2027-01-02T21:25:00+06:30').toISOString()],
      ['FINALIZE', new Date('2027-01-02T21:37:00+06:30').toISOString()],
    ]);
  });
});
