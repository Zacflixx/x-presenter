import { describe, expect, it } from 'vitest';
import {
  EMPTY_TIMERS,
  anyRunning,
  clockElapsedMs,
  clockUntouched,
  countdownRemainingMs,
  formatClock,
  formatCountdown,
  pauseClock,
  pauseCountdown,
  resetClock,
  resetCountdown,
  setPlanned,
  settle,
  startClock,
  startCountdown
} from './timers';
import type { ServiceTimers } from './types';
import { arranged, moveInOrder, validOrder } from './decks';
import { moveTo, setOrder } from './setlist';
import { AMAZING_GRACE_PLAIN, makeSong } from './testSongs';

const SECOND = 1000;

describe('service clock', () => {
  it('counts only while running, and can pause and reset', () => {
    let c = EMPTY_TIMERS.clock;
    expect(clockUntouched(c)).toBe(true);
    c = startClock(c, 1000);
    expect(clockElapsedMs(c, 1000 + 5 * SECOND)).toBe(5000);
    expect(startClock(c, 99999)).toBe(c);
    c = pauseClock(c, 1000 + 5 * SECOND);
    expect(clockElapsedMs(c, 1000 + 60 * SECOND)).toBe(5000);
    c = startClock(c, 100000);
    expect(clockElapsedMs(c, 103000)).toBe(8000);
    c = resetClock(c);
    expect(clockElapsedMs(c, 200000)).toBe(0);
    expect(clockUntouched(c)).toBe(true);
  });
  it('limits the planned length', () => {
    expect(setPlanned(EMPTY_TIMERS.clock, 90).plannedMin).toBe(90);
    expect(setPlanned(EMPTY_TIMERS.clock, 0).plannedMin).toBe(1);
    expect(setPlanned(EMPTY_TIMERS.clock, 9999).plannedMin).toBe(600);
    expect(setPlanned(EMPTY_TIMERS.clock, Number.NaN).plannedMin).toBe(70);
  });
});

describe('countdowns', () => {
  const total = 5 * 60 * SECOND;
  it('runs down, pauses, resets and restarts from the full time after reaching zero', () => {
    expect(countdownRemainingMs(undefined, total, 0)).toBe(total);
    let c = startCountdown(undefined, total, 10_000);
    expect(countdownRemainingMs(c, total, 10_000 + 60 * SECOND)).toBe(total - 60 * SECOND);
    c = pauseCountdown(c, total, 10_000 + 60 * SECOND);
    expect(countdownRemainingMs(c, total, 10_000 + 999 * SECOND)).toBe(total - 60 * SECOND);
    c = startCountdown(c, total, 500_000);
    expect(countdownRemainingMs(c, total, 500_000 + 10 * SECOND)).toBe(total - 70 * SECOND);
    expect(countdownRemainingMs(c, total, 500_000 + 999 * SECOND)).toBe(0);
    const done = { endsAt: null, remainingMs: 0 };
    expect(startCountdown(done, total, 1)).toEqual({ endsAt: 1 + total, remainingMs: total });
    expect(resetCountdown(total)).toEqual({ endsAt: null, remainingMs: total });
  });
  it('settles countdowns that ran out and reports what is running', () => {
    const timers: ServiceTimers = { ...EMPTY_TIMERS, countdowns: { a: { endsAt: 100, remainingMs: 100 }, b: { endsAt: 9000, remainingMs: 9000 } } };
    const settled = settle(timers, 500);
    expect(settled.countdowns.a).toEqual({ endsAt: null, remainingMs: 0 });
    expect(settled.countdowns.b?.endsAt).toBe(9000);
    expect(settle(settled, 500)).toBe(settled);
    expect(anyRunning(settled, 500)).toBe(true);
    expect(anyRunning(EMPTY_TIMERS, 500)).toBe(false);
  });
  it('formats times', () => {
    expect(formatCountdown(300)).toBe('5:00');
    expect(formatCountdown(7.2)).toBe('0:08');
    expect(formatCountdown(3900)).toBe('1:05:00');
    expect(formatCountdown(-3)).toBe('0:00');
    expect(formatClock(2538)).toBe('00:42:18');
  });
});

describe('custom slide order for a song', () => {
  const song = makeSong('grace', AMAZING_GRACE_PLAIN, 'Amazing Grace'); // two verses, one slide each
  it('validates orders', () => {
    expect(validOrder([0, 1], 2)).toBe(true);
    expect(validOrder([1, 1, 0], 2)).toBe(true);
    expect(validOrder([2], 2)).toBe(false);
    expect(validOrder([], 2)).toBe(false);
    expect(validOrder(undefined, 2)).toBe(false);
    expect(validOrder([0.5], 2)).toBe(false);
  });
  it('reorders and repeats slides, ignoring a bad order', () => {
    expect(arranged(song, [1, 0]).sections.map((s) => s.label)).toEqual(['Verse 2', 'Verse 1']);
    expect(arranged(song, [0, 1, 0]).sections.map((s) => s.label)).toEqual(['Verse 1', 'Verse 2', 'Verse 1']);
    expect(arranged(song, [5])).toBe(song);
    expect(arranged(song, undefined)).toBe(song);
  });
  it('moves a slide within the order', () => {
    expect(moveInOrder(undefined, 3, 0, 2)).toEqual([1, 2, 0]);
    expect(moveInOrder([1, 2, 0], 3, 2, 0)).toEqual([0, 1, 2]);
    expect(moveInOrder(undefined, 3, 1, 1)).toBeNull();
    expect(moveInOrder(undefined, 3, 0, 9)).toBeNull();
  });
  it('moves setlist items to a position and stores or clears an order', () => {
    const list = [
      { id: 'a', kind: 'song' as const, songId: 'x' },
      { id: 'b', kind: 'song' as const, songId: 'y' },
      { id: 'c', kind: 'song' as const, songId: 'z' }
    ];
    expect(moveTo(list, 'a', 2).map((i) => i.id)).toEqual(['b', 'c', 'a']);
    expect(moveTo(list, 'c', 0).map((i) => i.id)).toEqual(['c', 'a', 'b']);
    expect(moveTo(list, 'c', 99).map((i) => i.id)).toEqual(['a', 'b', 'c']);
    expect(moveTo(list, 'nope', 0)).toEqual(list);
    const ordered = setOrder(list, 'a', [1, 0]);
    expect(ordered[0]).toMatchObject({ order: [1, 0] });
    expect(setOrder(ordered, 'a', null)[0]).not.toHaveProperty('order');
  });
});
