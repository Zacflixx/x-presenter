import { describe, expect, it } from 'vitest';
import { deckOf, draftOf, itemFromDraft, welcomeLines } from './decks';
import { splitProse } from './prose';
import { applyPresenterCommand, initialPresenter } from './presenter';
import {
  cleanTitle,
  duplicateService,
  isIsoDate,
  newService,
  sortServices,
  summarise,
  todayIso
} from './services';
import { addDraft, addSong, removeSong, setCue, updateItem } from './setlist';
import { isMediaName, isVideoName } from './media';
import { AA, DEFAULT_BACKGROUND, DARK_TEXT, WHITE, contrastBetween, luminance, overlayFor, sameBackground, styleFor } from './style';
import { AMAZING_GRACE_PLAIN, makeSong } from './testSongs';
import type { SetlistItem, Song, Welcome } from './types';
import { buildOperatorView, buildProjectorView } from './view';

const grace = makeSong('grace', AMAZING_GRACE_PLAIN, 'Amazing Grace');
const songs = (id: string): Song | undefined => (id === 'grace' ? grace : undefined);
const welcome: Welcome = { text: 'Welcome to Hope Church\nSunday 10am', image: 'logo.png' };

describe('splitProse', () => {
  it('starts a new slide at each blank line', () => {
    expect(splitProse('First paragraph.\n\nSecond paragraph.')).toEqual(['First paragraph.', 'Second paragraph.']);
  });
  it('joins hard-wrapped lines and packs short sentences together', () => {
    expect(splitProse('God is our refuge\nand strength. A very present help\nin trouble.')).toEqual([
      'God is our refuge and strength. A very present help in trouble.'
    ]);
  });
  it('splits long text at sentence ends, and very long sentences at spaces', () => {
    const sentence = 'The Lord of hosts is with us; the God of Jacob is our fortress.';
    const chunks = splitProse(`${sentence} ${sentence} ${sentence}`, 100);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((c) => c.length <= 100)).toBe(true);
    const longWord = splitProse('word '.repeat(80), 60);
    expect(longWord.every((c) => c.length <= 60)).toBe(true);
    expect(longWord.join(' ').split(' ').length).toBe(80);
  });
  it('returns nothing for empty text', () => {
    expect(splitProse('  \n\n ')).toEqual([]);
  });
});

describe('background styles keep text readable (WCAG AA)', () => {
  it('knows the extremes', () => {
    expect(luminance('#ffffff')).toBeCloseTo(1);
    expect(luminance('#000000')).toBeCloseTo(0);
    expect(contrastBetween(1, 0)).toBeCloseTo(21);
    expect(luminance('not a colour')).toBe(0);
  });

  it('uses white text on the default gradient', () => {
    const s = styleFor(DEFAULT_BACKGROUND);
    expect(s.textColor).toBe(WHITE);
    expect(s.overlay).toBe(0);
    expect(s.contrast).toBeGreaterThanOrEqual(AA);
  });

  it('switches to dark text on a light colour', () => {
    const s = styleFor({ kind: 'color', color: '#f5f0e0' });
    expect(s.textColor).toBe(DARK_TEXT);
    expect(s.contrast).toBeGreaterThanOrEqual(AA);
  });

  it('always reaches AA for any solid colour', () => {
    for (let r = 0; r <= 255; r += 51) {
      for (let g = 0; g <= 255; g += 51) {
        for (let b = 0; b <= 255; b += 51) {
          const hex = `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
          expect(styleFor({ kind: 'color', color: hex }).contrast, hex).toBeGreaterThanOrEqual(AA);
        }
      }
    }
  });

  it('darkens a gradient that mixes light and dark', () => {
    const s = styleFor({ kind: 'gradient', from: '#ffffff', to: '#000000', angle: 90 });
    expect(s.textColor).toBe(WHITE);
    expect(s.overlay).toBeGreaterThan(0.5);
    expect(s.contrast).toBeGreaterThanOrEqual(AA);
  });

  it('adds a stronger overlay to brighter pictures, with a ceiling', () => {
    expect(overlayFor(0.05)).toBe(0);
    const mid = overlayFor(0.5);
    const bright = overlayFor(1);
    expect(mid).toBeGreaterThan(0);
    expect(bright).toBeGreaterThan(mid);
    expect(bright).toBeLessThanOrEqual(0.85);
    const style = styleFor({ kind: 'image', file: 'a.jpg', maxLuminance: 0.9 });
    expect(style.image).toBe('a.jpg');
    expect(style.contrast).toBeGreaterThanOrEqual(AA);
  });

  it('copes with bad values', () => {
    const s = styleFor({ kind: 'gradient', from: 'oops', to: '#123', angle: Number.NaN });
    expect(s.base).toContain('linear-gradient(180deg');
    expect(s.contrast).toBeGreaterThanOrEqual(AA);
  });
});

describe('items other than songs', () => {
  it('builds a notice from its title and body', () => {
    const item = itemFromDraft('n1', { kind: 'notice', title: 'Youth night', body: 'Friday at 7pm.\n\nBring a friend.' });
    const deck = deckOf(item, songs, welcome);
    expect(deck?.sections.map((s) => s.label)).toEqual(['Notice', 'Details']);
    expect(deck?.sections.flatMap((s) => s.slides.map((x) => x.lines[0]))).toEqual([
      'Youth night',
      'Friday at 7pm.',
      'Bring a friend.'
    ]);
    expect(deck?.title).toBe('Youth night');
    expect(deck?.itemKind).toBe('notice');
  });

  it('builds a reading with its reference first', () => {
    const item = itemFromDraft('r1', { kind: 'reading', reference: 'Psalm 46:1-2', text: 'God is our refuge and strength.' });
    const deck = deckOf(item, songs, welcome);
    expect(deck?.sections.map((s) => s.label)).toEqual(['Reading', 'Passage']);
    expect(deck?.title).toBe('Psalm 46:1-2');
  });

  it('skips empty parts and falls back to defaults', () => {
    const empty = deckOf(itemFromDraft('n2', { kind: 'notice', title: '', body: '' }), songs, welcome);
    expect(empty?.sections).toEqual([]);
    const closing = deckOf(itemFromDraft('c1', { kind: 'closing', text: '' }), songs, welcome);
    expect(closing?.sections[0]?.slides.length).toBeGreaterThan(0);
  });

  it('shows the welcome text and picture on a welcome item', () => {
    const deck = deckOf(itemFromDraft('w1', { kind: 'welcome' }), songs, welcome);
    expect(deck?.sections[0]?.slides[0]).toEqual({ lines: ['Welcome to Hope Church', 'Sunday 10am'], image: 'logo.png' });
    expect(welcomeLines({ text: '  ', image: null })).toEqual(['Welcome']);
  });

  it('lets an item background override the song background', () => {
    const song: Song = { ...grace, background: { kind: 'color', color: '#112233' } };
    const lookup = (id: string): Song | undefined => (id === 'grace' ? song : undefined);
    const plain: SetlistItem = { id: 'i1', kind: 'song', songId: 'grace' };
    const overridden: SetlistItem = { ...plain, background: { kind: 'color', color: '#445566' } };
    expect(deckOf(plain, lookup, welcome)?.background).toEqual({ kind: 'color', color: '#112233' });
    expect(deckOf(overridden, lookup, welcome)?.background).toEqual({ kind: 'color', color: '#445566' });
    expect(deckOf({ id: 'gone', kind: 'song', songId: 'missing' }, lookup, welcome)).toBeUndefined();
  });

  it('plays through a mixed service like any other', () => {
    let list: SetlistItem[] = [];
    list = addDraft(list, { kind: 'welcome' }, 'w');
    list = addSong(list, 'grace', 'g');
    list = addDraft(list, { kind: 'notice', title: 'Notices', body: 'Tea after the service.' }, 'n');
    const lookup = (item: SetlistItem): Song | undefined => deckOf(item, songs, welcome);
    let state = initialPresenter();
    const seen: string[] = [];
    for (let i = 0; i < 12; i++) {
      state = applyPresenterCommand(state, { type: 'next' }, list, lookup);
      const view = buildProjectorView(state, list, lookup);
      if (view.kind === 'lyrics') seen.push(view.songTitle);
    }
    expect(seen[0]).toBe('Welcome slide');
    expect(seen).toContain('Amazing Grace');
    expect(seen[seen.length - 1]).toBe('Notices');
    const op = buildOperatorView(state, list, lookup);
    expect(op.outline.map((o) => o.itemKind)).toEqual(['welcome', 'song', 'notice']);
    expect(op.outline[1]?.songId).toBe('grace');
    expect(op.outline[0]?.songId).toBeNull();
  });

  it('edits and removes items', () => {
    let list = addDraft([], { kind: 'notice', title: 'A', body: 'b' }, 'n');
    list = setCue(list, 'n', 'Smile');
    list = updateItem(list, 'n', { kind: 'notice', title: 'New', body: 'text' }, { kind: 'color', color: '#000000' });
    expect(list[0]).toMatchObject({ kind: 'notice', title: 'New', cue: 'Smile', background: { kind: 'color' } });
    list = updateItem(list, 'n', { kind: 'closing', text: 'wrong kind' }, null);
    expect(list[0]).toMatchObject({ kind: 'notice', title: 'New' });
    expect(list[0]).not.toHaveProperty('background');
    expect(draftOf(list[0] as SetlistItem)).toEqual({ kind: 'notice', title: 'New', body: 'text' });
    expect(draftOf({ id: 's', kind: 'song', songId: 'x' })).toBeNull();
    expect(removeSong(addSong(list, 'grace', 'g'), 'grace').map((i) => i.id)).toEqual(['n']);
  });
});

describe('saved services', () => {
  it('validates dates and titles', () => {
    expect(isIsoDate('2026-12-06')).toBe(true);
    expect(isIsoDate('2026-02-30')).toBe(false);
    expect(isIsoDate('6 Dec')).toBe(false);
    expect(todayIso(new Date(2026, 11, 6))).toBe('2026-12-06');
    expect(cleanTitle('   ')).toBe('Sunday Service');
    expect(cleanTitle('  Carols  ')).toBe('Carols');
  });

  it('sorts newest first and summarises', () => {
    const a = newService('a', 'Morning', '2026-12-06');
    const b = newService('b', 'Evening', '2026-12-13');
    const c = newService('c', 'Alpha', '2026-12-06');
    expect(sortServices([a, b, c]).map((s) => s.id)).toEqual(['b', 'c', 'a']);
    expect(summarise([a])[0]).toEqual({ id: 'a', title: 'Morning', date: '2026-12-06', itemCount: 0 });
  });

  it('duplicates with new item ids and a fresh position', () => {
    let n = 0;
    const source = {
      ...newService('a', 'Morning', '2026-12-06'),
      items: addSong([], 'grace', 'item1'),
      cursor: { itemIndex: 0, sectionIndex: 2, slideIndex: 0 }
    };
    const copy = duplicateService(source, 'b', '2026-12-13', () => `new${++n}`);
    expect(copy.title).toBe('Morning (copy)');
    expect(copy.date).toBe('2026-12-13');
    expect(copy.items[0]).toEqual({ id: 'new1', kind: 'song', songId: 'grace' });
    expect(copy.cursor.sectionIndex).toBe(0);
    expect(source.items[0]?.id).toBe('item1');
  });
});

describe('video loop backgrounds', () => {
  it('keeps the poster for thumbnails, names the video, and darkens it like a picture', () => {
    const style = styleFor({ kind: 'video', file: 'a.mp4', poster: 'a-poster.jpg', maxLuminance: 0.9 });
    expect(style.video).toBe('a.mp4');
    expect(style.image).toBe('a-poster.jpg');
    expect(style.overlay).toBeGreaterThan(0.5);
    expect(style.contrast).toBeGreaterThanOrEqual(AA);
    expect(styleFor({ kind: 'video', file: 'a.mp4', poster: null, maxLuminance: 0 })).toMatchObject({ image: null, overlay: 0 });
    expect(styleFor({ kind: 'image', file: 'a.jpg', maxLuminance: 0.5 }).video).toBeNull();
    expect(styleFor(DEFAULT_BACKGROUND).video).toBeNull();
  });
  it('compares backgrounds, and checks media file names', () => {
    expect(sameBackground({ kind: 'video', file: 'a.mp4', poster: null, maxLuminance: 0.1 }, { kind: 'video', file: 'a.mp4', poster: 'p.jpg', maxLuminance: 0.9 })).toBe(true);
    expect(sameBackground({ kind: 'video', file: 'a.mp4', poster: null, maxLuminance: 0.1 }, { kind: 'image', file: 'a.mp4', maxLuminance: 0.1 })).toBe(false);
    expect(isMediaName('6b116e07-c888-417a.webm')).toBe(true);
    expect(isMediaName('abc-poster.jpg')).toBe(true);
    expect(isVideoName('a.mp4')).toBe(true);
    expect(isVideoName('a.png')).toBe(false);
    for (const bad of ['../x.png', 'a.exe', 'a.MP4', 'a b.png', '', 'x/y.png', 'a.png.exe']) expect(isMediaName(bad), bad).toBe(false);
  });
});