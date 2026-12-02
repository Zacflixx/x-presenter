/**
 * Stage cues: short notes (and countdowns) for the band and singers, shown on the stage display only.
 * The congregation never sees them. A cue is shown either as a strip along the bottom of the stage display
 * or as a full-screen takeover, and it can carry a countdown.
 * Pure code.
 */

export type CueMode = 'bottom' | 'full';

export interface StageCue {
  readonly id: string;
  readonly text: string;
  readonly mode: CueMode;
  /** A countdown that starts when the cue is shown, or null for none. */
  readonly minutes: number | null;
}

/** What the stage display draws. `remainingMs` is null when the cue has no countdown. */
export interface StageCueView {
  readonly text: string;
  readonly mode: CueMode;
  readonly remainingMs: number | null;
}

export const MAX_CUES = 30;
export const MAX_CUE_TEXT = 120;
export const MAX_CUE_MINUTES = 600;

export const DEFAULT_CUES: readonly StageCue[] = [
  { id: 'cue-wrap', text: 'Wrap up this song', mode: 'bottom', minutes: null },
  { id: 'cue-repeat', text: 'Repeat the chorus', mode: 'bottom', minutes: null },
  { id: 'cue-break', text: 'Break', mode: 'full', minutes: 5 }
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Checks a cue from the screen or from the saved file. A cue needs some words or a countdown. */
export function cleanCue(raw: unknown, id: string): StageCue | null {
  if (!isRecord(raw)) return null;
  const text = typeof raw['text'] === 'string' ? Array.from(raw['text'], (c) => (c.charCodeAt(0) < 32 ? ' ' : c)).join('').trim().slice(0, MAX_CUE_TEXT) : '';
  const m = raw['minutes'];
  const minutes = typeof m === 'number' && Number.isFinite(m) && m >= 1 ? Math.min(MAX_CUE_MINUTES, Math.round(m)) : null;
  if (text === '' && minutes === null) return null;
  return { id, text, mode: raw['mode'] === 'full' ? 'full' : 'bottom', minutes };
}

export function parseCues(raw: unknown): StageCue[] | null {
  if (!Array.isArray(raw)) return null;
  const out: StageCue[] = [];
  for (const item of raw as unknown[]) {
    const id = isRecord(item) && typeof item['id'] === 'string' && item['id'] !== '' ? item['id'].slice(0, 80) : null;
    const cue = id === null ? null : cleanCue(item, id);
    if (cue && !out.some((c) => c.id === cue.id)) out.push(cue);
  }
  return out.slice(0, MAX_CUES);
}

/** The cue on the stage display now, or null. */
export interface ActiveCue {
  /** The saved cue this came from, or null for one typed and shown without saving. */
  readonly id: string | null;
  readonly text: string;
  readonly mode: CueMode;
  /** When the countdown reaches zero, in milliseconds since 1970, or null for no countdown. */
  readonly endsAt: number | null;
}

export function startCue(cue: { id: string | null; text: string; mode: CueMode; minutes: number | null }, nowMs: number): ActiveCue {
  return { id: cue.id, text: cue.text, mode: cue.mode, endsAt: cue.minutes === null ? null : nowMs + cue.minutes * 60000 };
}

export function cueView(active: ActiveCue | null, nowMs: number): StageCueView | null {
  if (!active) return null;
  return { text: active.text, mode: active.mode, remainingMs: active.endsAt === null ? null : Math.max(0, active.endsAt - nowMs) };
}

/** True while the countdown is running (and for a moment after it ends), so the screens keep redrawing. */
export function cueNeedsRedraw(active: ActiveCue | null, nowMs: number): boolean {
  return active !== null && active.endsAt !== null && nowMs - active.endsAt < 1500;
}
