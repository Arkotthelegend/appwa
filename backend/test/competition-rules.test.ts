import { describe, expect, it } from 'vitest';
import { eloDelta, expectedScore, leagueFor, midnight, pairKey, pairPlayers, peerOutcome, weekStart, yangonDay } from '../src/competition-rules';

describe('competitive rules', () => {
  it('crosses Yangon midnight and starts a new week at Monday 00:00', () => {
    expect(yangonDay(new Date('2026-09-13T17:29:59.999Z'))).toBe('2026-09-13');
    expect(yangonDay(new Date('2026-09-13T17:30:00.000Z'))).toBe('2026-09-14');
    expect(weekStart('2026-09-13').toISOString()).toBe('2026-09-06T17:30:00.000Z');
    expect(weekStart('2026-09-14')).toEqual(midnight('2026-09-14'));
  });

  it('uses the expected peer score and symmetric Elo rounding', () => {
    expect(expectedScore(1400, 1000)).toBeCloseTo(10 / 11);
    expect(eloDelta(1000, 1000, 1, 24)).toBe(12);
    expect(eloDelta(1000, 1000, -1, 24)).toBe(-12);
    expect(eloDelta(1000, 1000, 0, 24)).toBe(0);
    expect(eloDelta(1400, 1000, 1, 24)).toBe(2);
    expect(eloDelta(1000, 1400, 1, 24)).toBe(22);
    expect(eloDelta(1000, 1000, 1, 32)).toBe(16);
    expect(eloDelta(900, 1400, 0, 24)).toBe(-eloDelta(1400, 900, 0, 24));
  });

  it('orders pairs deterministically, avoids a recent opponent and leaves an odd entrant unmatched', () => {
    const players = [{ userId: 'd', rating: 900 }, { userId: 'b', rating: 1000 }, { userId: 'a', rating: 1000 },
      { userId: 'c', rating: 990 }, { userId: 'e', rating: 800 }];
    const pairs = pairPlayers(players, new Set([pairKey('b', 'a')]));
    expect(pairs.map(({ a, b }) => a.userId + b.userId)).toEqual(['ac', 'bd']);
    expect(pairPlayers(players.slice(1, 3), new Set([pairKey('a', 'b')]))[0]?.repeated).toBe(true);
    expect(peerOutcome({ score: 2, correctCount: 2 }, { score: 2, correctCount: 1 })).toBe(1);
    expect(peerOutcome({ score: 2, correctCount: 2 }, { score: 2, correctCount: 2 })).toBe(0);
  });

  it('derives league and next threshold from configurable rules', () => {
    const cutoffs = [800, 950, 1200, 1500, 1800];
    expect(leagueFor(799, cutoffs)).toMatchObject({ name: 'Bronze', next: 'Silver', pointsToNext: 1 });
    expect(leagueFor(950, cutoffs)).toMatchObject({ name: 'Gold', next: 'Platinum', pointsToNext: 250 });
    expect(leagueFor(1800, cutoffs)).toMatchObject({ name: 'Master', next: null, pointsToNext: 0 });
  });
});
