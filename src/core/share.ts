import type { ShareSource } from './types';

/** What the operator can share: a whole screen or one window, as listed by the system. */
export const SHARE_ID = /^(screen|window):\d+:\d+$/;

export function isShareId(value: string): boolean {
  return SHARE_ID.test(value);
}

export const DEFAULT_SHARE_VOLUME = 0.8;

export function clampVolume(value: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, Math.round(value * 100) / 100)) : DEFAULT_SHARE_VOLUME;
}

export interface RawSource {
  readonly id: string;
  readonly name: string;
  readonly thumbnail: string | null;
}

export interface ClassifyContext {
  /** Display id of the projector screen, or null when it is not open. */
  readonly projectorDisplayId: number | null;
  /** Names of this app's own windows, which must not be shared back onto the projector. */
  readonly ownTitles: readonly string[];
}

/**
 * Turns the system's list of sources into what the operator sees. Sharing the projector's own screen,
 * or one of this app's windows, would show the projector inside itself, so those are listed but switched off.
 */
export function classifySource(raw: RawSource, ctx: ClassifyContext): ShareSource {
  const kind = raw.id.startsWith('screen:') ? 'screen' : 'window';
  let reason: string | null = null;
  if (kind === 'screen' && ctx.projectorDisplayId !== null) {
    const displayId = Number(raw.id.split(':')[1]);
    if (displayId === ctx.projectorDisplayId) reason = 'This is the projector screen. Sharing it would show the projector inside itself.';
  }
  if (kind === 'window' && ctx.ownTitles.some((t) => t !== '' && raw.name.includes(t))) {
    reason = 'This is an X-Presenter window.';
  }
  return {
    id: raw.id,
    name: raw.name.trim() === '' ? (kind === 'screen' ? 'Screen' : 'Window') : raw.name.trim().slice(0, 120),
    kind,
    thumbnail: raw.thumbnail,
    usable: reason === null,
    reason
  };
}

/** Screens first (in order), then windows by name. */
export function sortSources(list: readonly ShareSource[]): ShareSource[] {
  return [...list].sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name, 'en-GB') : a.kind === 'screen' ? -1 : 1));
}
