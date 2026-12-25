import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import { scoreFor, sessionStatus } from '../src/learning-sessions';
import { LearningProgress, studyStreak } from '../src/learning-progress';
import { gradeChoices } from '../src/practice';
import type { Database } from '../src/database';
import type { Curriculum } from '../src/curriculum';
import type { LearningClock, LearningSessions } from '../src/learning-sessions';

const options = [{ id: 'a', isCorrect: true }, { id: 'b', isCorrect: false }, { id: 'c', isCorrect: true }];

describe('Phase 3 learning rules', () => {
  it('grades single-choice and true/false by the single revision key', () => {
    for (const choices of [options.slice(0, 2), [{ id: 'true', isCorrect: false }, { id: 'false', isCorrect: true }]]) {
      const correct = choices.find(({ isCorrect }) => isCorrect)!;
      const wrong = choices.find(({ isCorrect }) => !isCorrect)!;
      expect(gradeChoices(choices, [correct.id], false)).toBe(true);
      expect(gradeChoices(choices, [wrong.id], false)).toBe(false);
      expect(() => gradeChoices(choices, [correct.id, wrong.id], false)).toThrow();
    }
  });

  it('requires an exact multiple-choice set and rejects invalid selections', () => {
    expect(gradeChoices(options, ['c', 'a'], true)).toBe(true);
    expect(gradeChoices(options, ['a'], true)).toBe(false);
    expect(gradeChoices(options, ['a', 'b', 'c'], true)).toBe(false);
    for (const invalid of [[], ['a', 'a'], ['a', 'foreign']]) {
      expect(() => gradeChoices(options, invalid, true)).toThrow();
    }
  });

  it('scores incorrect and unanswered separately with configurable weights', () => {
    expect(scoreFor(10, 7, 5)).toBe(5);
    expect(scoreFor(10, 7, 5, { correct: 2, incorrect: -1, unanswered: 0 })).toBe(8);
  });

  it('keeps a streak through yesterday and counts only contiguous Yangon study days', () => {
    const days = ['2026-12-31', '2027-01-01', '2027-01-01', '2026-12-29'];
    expect(studyStreak('2027-01-01', days)).toBe(2);
    expect(studyStreak('2027-01-02', days)).toBe(2);
    expect(studyStreak('2027-01-03', days)).toBe(0);
  });

  it('distinguishes active, submitted, and deadline-finalized exams', () => {
    const end = new Date('2026-11-10T00:00:00.000Z');
    expect(sessionStatus('EXAM', null, end)).toBe('ACTIVE');
    expect(sessionStatus('EXAM', new Date(end.getTime() - 1), end)).toBe('COMPLETED');
    expect(sessionStatus('EXAM', end, end)).toBe('EXPIRED');
  });

  it('excludes uncompleted practice sessions from history while keeping active exams', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const expire = vi.fn().mockResolvedValue(undefined);
    const progress = new LearningProgress(
      { practiceSession: { findMany } } as unknown as Database,
      { expire } as unknown as LearningSessions,
      {} as LearningClock,
      {} as Curriculum,
    );
    await progress.history('user-1');
    expect(expire).toHaveBeenCalledWith('user-1');
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        userId: 'user-1',
        competitionEventId: null,
        items: { some: {} },
        NOT: { mode: 'PRACTICE', completedAt: null },
      }),
    }));
  });
});
