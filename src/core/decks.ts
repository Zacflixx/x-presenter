import { splitProse } from './prose';
import type { ItemDraft, Section, SetlistItem, Slide, Song, Welcome } from './types';

export const DEFAULT_WELCOME: Welcome = { text: 'Welcome', image: null };
export const DEFAULT_CLOSING = 'Thank you for joining us.\nGo in peace.';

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
    case 'song':
      return 'Song';
  }
}

/**
 * Builds the slides for a setlist item. Songs come from the library; notices, readings,
 * welcome and closing items are made from their own text, so they behave exactly like a song.
 * Returns undefined for a song that is no longer in the library.
 */
export function deckOf(
  item: SetlistItem,
  songs: (songId: string) => Song | undefined,
  welcome: Welcome
): Song | undefined {
  const base = { author: null, key: null, source: '', id: item.id };
  const background = item.background;
  switch (item.kind) {
    case 'song': {
      const song = songs(item.songId);
      if (!song) return undefined;
      const merged = background ?? song.background;
      return { ...song, itemKind: 'song', ...(merged ? { background: merged } : {}) };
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
        ...(background ? { background } : {})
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
        ...(background ? { background } : {})
      };
    case 'welcome':
      return {
        ...base,
        title: itemTitle(item),
        itemKind: 'welcome',
        sections: [
          { id: 's0', label: 'Welcome', kind: 'other', slides: [{ lines: welcomeLines(welcome), image: welcome.image }] }
        ],
        ...(background ? { background } : {})
      };
    case 'closing': {
      const slides = proseSlides(item.text.trim() === '' ? DEFAULT_CLOSING : item.text);
      return {
        ...base,
        title: itemTitle(item),
        itemKind: 'closing',
        sections: compact([section(0, 'Closing', slides)]),
        ...(background ? { background } : {})
      };
    }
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
  }
}
