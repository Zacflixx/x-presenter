import type { DisplayMode, SetlistItem, SongLookup } from './types';

export interface Cursor {
  readonly itemIndex: number;
  readonly sectionIndex: number;
  readonly slideIndex: number;
}

export interface PresenterState {
  readonly cursor: Cursor;
  readonly mode: DisplayMode;
}

export type PresenterCommand =
  | { readonly type: 'next' }
  | { readonly type: 'prev' }
  | { readonly type: 'blank' }
  | { readonly type: 'logo' }
  /** Background only, no text. */
  | { readonly type: 'clear' }
  /** Show the selected slide (leave blank, logo or clear). */
  | { readonly type: 'live' }
  | {
      readonly type: 'jump';
      readonly itemIndex: number;
      readonly sectionIndex: number;
      /** Defaults to the first slide of the section. */
      readonly slideIndex?: number;
    };

/** The service starts on the logo / welcome slide. */
export function initialPresenter(): PresenterState {
  return { cursor: { itemIndex: 0, sectionIndex: 0, slideIndex: 0 }, mode: 'logo' };
}

/** Every slide in the setlist, in order. Songs that no longer exist are skipped. */
export function flattenFrames(setlist: readonly SetlistItem[], lookup: SongLookup): Cursor[] {
  const frames: Cursor[] = [];
  setlist.forEach((item, itemIndex) => {
    const song = lookup(item.songId);
    if (!song) return;
    song.sections.forEach((section, sectionIndex) => {
      section.slides.forEach((_slide, slideIndex) => {
        frames.push({ itemIndex, sectionIndex, slideIndex });
      });
    });
  });
  return frames;
}

function compare(a: Cursor, b: Cursor): number {
  return a.itemIndex - b.itemIndex || a.sectionIndex - b.sectionIndex || a.slideIndex - b.slideIndex;
}

/** Index of the cursor in the frame list, or the first frame after it, or the last frame. */
function frameIndexOf(frames: readonly Cursor[], cursor: Cursor): number {
  if (frames.length === 0) return -1;
  const found = frames.findIndex((f) => compare(f, cursor) >= 0);
  return found === -1 ? frames.length - 1 : found;
}

/** Snaps the cursor onto a slide that exists (after the setlist or a song changed). */
export function reconcile(state: PresenterState, setlist: readonly SetlistItem[], lookup: SongLookup): PresenterState {
  const frames = flattenFrames(setlist, lookup);
  const idx = frameIndexOf(frames, state.cursor);
  const frame = frames[idx];
  if (!frame) return { cursor: initialPresenter().cursor, mode: state.mode };
  return { cursor: frame, mode: state.mode };
}

function step(
  state: PresenterState,
  setlist: readonly SetlistItem[],
  lookup: SongLookup,
  delta: 1 | -1
): PresenterState {
  const frames = flattenFrames(setlist, lookup);
  if (frames.length === 0) return state;
  const idx = frameIndexOf(frames, state.cursor);
  // From the logo slide the first press only reveals the slide that is already selected.
  const target = state.mode === 'logo' ? idx : Math.min(Math.max(idx + delta, 0), frames.length - 1);
  const frame = frames[target];
  if (!frame) return state;
  return { cursor: frame, mode: 'live' };
}

export function applyPresenterCommand(
  state: PresenterState,
  command: PresenterCommand,
  setlist: readonly SetlistItem[],
  lookup: SongLookup
): PresenterState {
  switch (command.type) {
    case 'next':
      return step(state, setlist, lookup, 1);
    case 'prev':
      return step(state, setlist, lookup, -1);
    case 'blank':
      return { ...state, mode: state.mode === 'blank' ? 'live' : 'blank' };
    case 'logo':
      return { ...state, mode: state.mode === 'logo' ? 'live' : 'logo' };
    case 'clear':
      return { ...state, mode: state.mode === 'clear' ? 'live' : 'clear' };
    case 'live': {
      if (state.mode === 'live') return state;
      const frames = flattenFrames(setlist, lookup);
      const frame = frames[frameIndexOf(frames, state.cursor)];
      return frame ? { cursor: frame, mode: 'live' } : state;
    }
    case 'jump': {
      const item = setlist[command.itemIndex];
      const song = item ? lookup(item.songId) : undefined;
      const section = song?.sections[command.sectionIndex];
      if (!section) return state;
      const slideIndex = command.slideIndex ?? 0;
      if (!section.slides[slideIndex]) return state;
      return {
        cursor: { itemIndex: command.itemIndex, sectionIndex: command.sectionIndex, slideIndex },
        mode: 'live'
      };
    }
  }
}
