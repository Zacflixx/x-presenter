import type { ClockState, CountdownState, ServiceTimers } from './types';

export const DEFAULT_PLANNED_MIN = 70;

export const EMPTY_TIMERS: ServiceTimers = {
  clock: { startedAt: null, elapsedMs: 0, plannedMin: DEFAULT_PLANNED_MIN },
  countdowns: {}
};

// ---- Service clock ----

export function clockElapsedMs(clock: ClockState, now: number): number {
  return clock.elapsedMs + (clock.startedAt === null ? 0 : Math.max(0, now - clock.startedAt));
}

export function clockRunning(clock: ClockState): boolean {
  return clock.startedAt !== null;
}

export function startClock(clock: ClockState, now: number): ClockState {
  return clock.startedAt === null ? { ...clock, startedAt: now } : clock;
}

export function pauseClock(clock: ClockState, now: number): ClockState {
  return clock.startedAt === null ? clock : { ...clock, startedAt: null, elapsedMs: clockElapsedMs(clock, now) };
}

export function resetClock(clock: ClockState): ClockState {
  return { ...clock, startedAt: null, elapsedMs: 0 };
}

export function setPlanned(clock: ClockState, minutes: number): ClockState {
  const m = Number.isFinite(minutes) ? Math.min(600, Math.max(1, Math.round(minutes))) : DEFAULT_PLANNED_MIN;
  return { ...clock, plannedMin: m };
}

/** True if the clock has never been started, so the first slide going live can start it. */
export function clockUntouched(clock: ClockState): boolean {
  return clock.startedAt === null && clock.elapsedMs === 0;
}

// ---- Countdowns ----

export function countdownRemainingMs(state: CountdownState | undefined, totalMs: number, now: number): number {
  if (!state) return totalMs;
  if (state.endsAt === null) return Math.max(0, Math.min(totalMs, state.remainingMs));
  return Math.max(0, Math.min(totalMs, state.endsAt - now));
}

export function countdownRunning(state: CountdownState | undefined, now: number): boolean {
  return state !== undefined && state.endsAt !== null && state.endsAt > now;
}

/** Starts, or resumes, a countdown. One that has run out starts again from the full time. */
export function startCountdown(state: CountdownState | undefined, totalMs: number, now: number): CountdownState {
  const remaining = countdownRemainingMs(state, totalMs, now);
  const from = remaining <= 0 ? totalMs : remaining;
  return { endsAt: now + from, remainingMs: from };
}

export function pauseCountdown(state: CountdownState | undefined, totalMs: number, now: number): CountdownState {
  return { endsAt: null, remainingMs: countdownRemainingMs(state, totalMs, now) };
}

export function resetCountdown(totalMs: number): CountdownState {
  return { endsAt: null, remainingMs: totalMs };
}

/** Marks countdowns that have run out as stopped at zero. Returns the same object if nothing changed. */
export function settle(timers: ServiceTimers, now: number): ServiceTimers {
  let changed = false;
  const countdowns: Record<string, CountdownState> = {};
  for (const [id, state] of Object.entries(timers.countdowns)) {
    if (state.endsAt !== null && state.endsAt <= now) {
      countdowns[id] = { endsAt: null, remainingMs: 0 };
      changed = true;
    } else {
      countdowns[id] = state;
    }
  }
  return changed ? { ...timers, countdowns } : timers;
}

export function anyRunning(timers: ServiceTimers, now: number): boolean {
  return clockRunning(timers.clock) || Object.values(timers.countdowns).some((c) => countdownRunning(c, now));
}

// ---- Formatting ----

/** 5:00, 0:07, or 1:05:00 for an hour or more. */
export function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, Math.ceil(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const two = (n: number): string => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${two(m)}:${two(sec)}` : `${m}:${two(sec)}`;
}

/** 00:42:18 */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${two(Math.floor(s / 3600))}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}`;
}
