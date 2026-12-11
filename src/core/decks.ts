import { isPictureName } from './media';
import { splitProse } from './prose';
import type { ImportedSlide, ItemDraft, Section, SetlistItem, Slide, Song, Welcome } from './types';

export const DEFAULT_WELCOME: Welcome = { text: 'Welcome', image: null };
export const DEFAULT_CLOSING = 'Thank you for joining us.\nGo in peace.';
export const DEFAULT_COUNTDOWN_TITLE = 'Service begins shortly';
export const DEFAULT_COUNTDOWN_MINUTES = 5;

/** Lines for the welcome / logo slide. Empty text falls back to "Welcome". */
export function welcomeLines(welcome: Welcome): string[] {
  const lines = welcome.text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l !== '');
  return lines.length > 0 ? lines : DEFAULT_WELCOME.text.split('\n');
}

function section(index: number, label: string, slides: Slide[]): Section | null {
  return slides.length === 0 ? null : { id: `s${index}`, label, kind: 'other', slides };
}

function compact(sections: Array<Section | null>): Section[] {
  const out = sections.filter((s): s is Section => s !== null);
  return out.map((s, i) => ({ ...s, id: `s${i}` }));
}

function proseSlides(text: string): Slide[] {
  return splitProse(text).map((chunk) => ({ lines: [chunk] }));
}

export const MAX_IMPORTED_SLIDES = 200;
const MAX_IMPORTED_LINES = 12;

/** Checks the slides of an imported presentation: a sensible number, short lines, and only our own picture names. */
export function cleanImportedSlides(raw: unknown): ImportedSlide[] {
  if (!Array.isArray(raw)) return [];
  const out: ImportedSlide[] = [];
  for (const entry of (raw as unknown[]).slice(0, MAX_IMPORTED_SLIDES)) {
    if (typeof entry !== 'object' || entry === null) continue;
    const e = entry as Record<string, unknown>;
    const lines = Array.isArray(e['lines'])
      ? (e['lines'] as unknown[])
          .filter((l): l is string => typeof l === 'string')
          .map((l) => l.trim().slice(0, 300))
          .filter((l) => l !== '')
          .slice(0, MAX_IMPORTED_LINES)
      : [];
    const image = typeof e['image'] === 'string' && isPictureName(e['image']) ? e['image'] : null;
    if (lines.length === 0 && image === null) continue;
    out.push({ lines, image, fill: image !== null && e['fill'] === true });
  }
  return out;
}

export function clampMinutes(minutes: number): number {
  return Number.isFinite(minutes) ? Math.min(180, Math.max(1, Math.round(minutes))) : DEFAULT_COUNTDOWN_MINUTES;
}

/** The text-only kinds of item, as editable text. */
export function draftOf(item: SetlistItem): ItemDraft | null {
  switch (item.kind) {
    case 'notice':
      return { kind: 'notice', title: item.title, body: item.body };
    case 'reading':
      return { kind: 'reading', reference: item.reference, text: item.text };
    case 'welcome':
      return { kind: 'welcome' };
    case 'closing':
      return { kind: 'closing', text: item.text };
    case 'countdown':
      return { kind: 'countdown', title: item.title, minutes: item.minutes };
    case 'slides':
      return { kind: 'slides', title: item.title, slides: item.slides };
    case 'header':
      return { kind: 'header', title: item.title };
    case 'song':
      return null;
  }
}

/** Short title for the setlist. */
export function itemTitle(item: SetlistItem): string {
  switch (item.kind) {
    case 'notice':
      return item.title.trim() || 'Notice';
    case 'reading':
      return item.reference.trim() || 'Reading';
    case 'welcome':
      return 'Welcome slide';
    case 'closing':
      return 'Closing';
    case 'countdown':
      return 'Countdown';
    case 'slides':
      return item.title.trim() || 'Slides';
    case 'header':
      return item.title.trim() || 'Header';
    case 'song':
      return 'Song';
  }
}

// ---- Custom slide order for a song in one service ----

interface FlatSlide {
  readonly sectionIndex: number;
  readonly slide: Slide;
}

function flatSlides(song: Song): FlatSlide[] {
  return song.sections.flatMap((s, sectionIndex) => s.slides.map((slide) => ({ sectionIndex, slide })));
}

export function slideCount(song: Song): number {
  return song.sections.reduce((n, s) => n + s.slides.length, 0);
}

/** An order is usable if it is not empty and every position exists in the song. */
export function validOrder(order: readonly number[] | undefined, total: number): order is readonly number[] {
  return order !== undefined && order.length > 0 && order.length <= 500 && order.every((n) => Number.isInteger(n) && n >= 0 && n < total);
}

/** The song with its slides in the order chosen for this service. Consecutive slides of one section stay together. */
export function arranged(song: Song, order: readonly number[] | undefined, orderOf?: number): Song {
  const flat = flatSlides(song);
  if (!validOrder(order, flat.length)) return song;
  // An order made for a different number of slides would pick the wrong ones. Show the song in its own order instead.
  if (orderOf !== undefined && orderOf !== flat.length) return song;
  const sections: Section[] = [];
  for (const position of order) {
    const entry = flat[position];
    if (!entry) continue;
    const original = song.sections[entry.sectionIndex];
    if (!original) continue;
    const last = sections[sections.length - 1];
    if (last && last.label === original.label && last.kind === original.kind) {
      sections[sections.length - 1] = { ...last, slides: [...last.slides, entry.slide] };
    } else {
      sections.push({ id: `s${sections.length}`, label: original.label, kind: original.kind, slides: [entry.slide] });
    }
  }
  return { ...song, sections };
}

/** Moves one slide from a position to another within the arranged order. */
export function moveInOrder(order: readonly number[] | undefined, total: number, from: number, to: number): number[] | null {
  const current = validOrder(order, total) ? [...order] : Array.from({ length: total }, (_, i) => i);
  if (from < 0 || from >= current.length || to < 0 || to >= current.length || from === to) return null;
  const [moved] = current.splice(from, 1);
  if (moved === undefined) return null;
  current.splice(to, 0, moved);
  return current;
}

/** Repeats the slide at `at` right after itself (for this service only). Null if `at` is not a slide. */
export function duplicateInOrder(order: readonly number[] | undefined, total: number, at: number): number[] | null {
  const current = validOrder(order, total) ? [...order] : Array.from({ length: total }, (_, i) => i);
  const value = current[at];
  if (value === undefined) return null;
  current.splice(at + 1, 0, value);
  return current;
}

/** Leaves one slide out of this service. The last slide cannot be removed. Null if nothing changes. */
export function removeFromOrder(order: readonly number[] | undefined, total: number, at: number): number[] | null {
  const current = validOrder(order, total) ? [...order] : Array.from({ length: total }, (_, i) => i);
  if (current.length <= 1 || at < 0 || at >= current.length) return null;
  current.splice(at, 1);
  return current;
}

/**
 * Builds the slides for a setlist item. Songs come from the library; notices, readings,
 * welcome, closing and countdown items are made from their own text, so they behave exactly like a song.
 * Returns undefined for a song that is no longer in the library.
 */
export function deckOf(
  item: SetlistItem,
  songs: (songId: string) => Song | undefined,
  welcome: Welcome
): Song | undefined {
  const base = { author: null, key: null, source: '', id: item.id };
  const background = item.background;
  const bg = background ? { background } : {};
  switch (item.kind) {
    case 'song': {
      const song = songs(item.songId);
      if (!song) return undefined;
      const merged = background ?? song.background;
      return arranged({ ...song, itemKind: 'song', ...(merged ? { background: merged } : {}) }, item.order, item.orderOf);
    }
    case 'notice':
      return {
        ...base,
        title: itemTitle(item),
        itemKind: 'notice',
        sections: compact([
          section(0, 'Notice', item.title.trim() ? [{ lines: [item.title.trim()] }] : []),
          section(1, 'Details', proseSlides(item.body))
        ]),
        ...bg
      };
    case 'reading':
      return {
        ...base,
        title: itemTitle(item),
        itemKind: 'reading',
        sections: compact([
          section(0, 'Reading', item.reference.trim() ? [{ lines: [item.reference.trim()] }] : []),
          section(1, 'Passage', proseSlides(item.text))
        ]),
        ...bg
      };
    case 'welcome':
      return {
        ...base,
        title: itemTitle(item),
        itemKind: 'welcome',
        sections: [
          { id: 's0', label: 'Welcome', kind: 'other', slides: [{ lines: welcomeLines(welcome), image: welcome.image }] }
        ],
        ...bg
      };
    case 'closing': {
      const slides = proseSlides(item.text.trim() === '' ? DEFAULT_CLOSING : item.text);
      return {
        ...base,
        title: itemTitle(item),
        itemKind: 'closing',
        sections: compact([section(0, 'Closing', slides)]),
        ...bg
      };
    }
    case 'header':
      // A divider in the playlist: no slides, so the presenter steps over it.
      return { ...base, title: itemTitle(item), itemKind: 'header', sections: [], ...bg };
    case 'countdown':
      return {
        ...base,
        title: itemTitle(item),
        itemKind: 'countdown',
        // The first line is replaced by the time left whenever the slide is drawn.
        sections: [
          {
            id: 's0',
            label: 'Countdown',
            kind: 'other',
            slides: [{ lines: ['0:00', item.title.trim() || DEFAULT_COUNTDOWN_TITLE], timer: true }]
          }
        ],
        ...bg
      };
    case 'slides':
      return {
        ...base,
        title: itemTitle(item),
        itemKind: 'slides',
        // One section, so Next and Previous simply walk through the imported slides.
        sections: compact([
          section(
            0,
            'Slides',
            item.slides.map((s): Slide => ({ lines: s.lines, image: s.image, ...(s.fill ? { fill: true } : {}) }))
          )
        ]),
        ...bg
      };
  }
}

/** Builds a new item (without an id) from what was typed in the editor. */
export function itemFromDraft(id: string, draft: ItemDraft): SetlistItem {
  switch (draft.kind) {
    case 'notice':
      return { id, kind: 'notice', title: draft.title.trim().slice(0, 120), body: draft.body.slice(0, 5000) };
    case 'reading':
      return { id, kind: 'reading', reference: draft.reference.trim().slice(0, 120), text: draft.text.slice(0, 20000) };
    case 'welcome':
      return { id, kind: 'welcome' };
    case 'closing':
      return { id, kind: 'closing', text: draft.text.slice(0, 2000) };
    case 'countdown':
      return { id, kind: 'countdown', title: draft.title.trim().slice(0, 120), minutes: clampMinutes(draft.minutes) };
    case 'slides':
      return { id, kind: 'slides', title: draft.title.trim().slice(0, 120), slides: cleanImportedSlides(draft.slides) };
    case 'header':
      return { id, kind: 'header', title: draft.title.trim().slice(0, 120) };
  }
}
