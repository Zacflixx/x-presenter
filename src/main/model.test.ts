import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AMAZING_GRACE_PLAIN, BE_THOU_MY_VISION_CHORDPRO } from '../core/testSongs';
import type { Background } from '../core/types';
import { AppModel } from './model';
import { FilePersistence, parseStoredData } from './persistence';
import type { LoadDeps, Persistence, StoredData } from './persistence';

class MemoryPersistence implements Persistence {
  data: StoredData | null = null;
  saves = 0;
  load(): StoredData | null {
    return this.data;
  }
  save(data: StoredData): void {
    this.data = data;
    this.saves++;
  }
}

const NOW = new Date(2026, 11, 6, 10, 0, 0);

function makeModel(persistence: Persistence = new MemoryPersistence()): { model: AppModel; changes: () => number } {
  let n = 0;
  let changes = 0;
  const model = new AppModel(
    persistence,
    { newId: () => `id${++n}${Math.random().toString(36).slice(2, 6)}`, newToken: () => 'token-token-token', now: () => NOW },
    () => {
      changes++;
    }
  );
  return { model, changes: () => changes };
}

const loadDeps: LoadDeps = { newToken: () => 'generated-token', newId: () => 'migrated-id', today: () => '2026-12-06' };
const song = (title: string, source: string, background: Background | null = null) =>
  ({ type: 'song/save', id: null, title, source, background }) as const;

describe('AppModel: songs and setlist', () => {
  it('starts with a public-domain sample song in a dated service', () => {
    const { model } = makeModel();
    const snap = model.snapshot();
    expect(snap.songs.map((s) => s.title)).toEqual(['Amazing Grace']);
    expect(snap.operator.outline).toHaveLength(1);
    expect(snap.operator.mode).toBe('logo');
    expect(snap.services).toEqual([{ id: snap.currentServiceId, title: 'Sunday Service', date: '2026-12-06', itemCount: 1 }]);
  });

  it('saves a new song, adds it to the setlist and shows it', () => {
    const { model, changes } = makeModel();
    expect(model.dispatch(song('Be Thou My Vision', BE_THOU_MY_VISION_CHORDPRO))).toBeNull();
    const saved = model.snapshot().songs.find((s) => s.title === 'Be Thou My Vision');
    expect(saved?.sectionCount).toBe(4);
    if (!saved) throw new Error('missing song');
    model.dispatch({ type: 'setlist/add', songId: saved.id });
    model.dispatch({ type: 'jump', itemIndex: 1, sectionIndex: 1 });
    expect(model.projectorView()).toMatchObject({ kind: 'lyrics', sectionLabel: 'Chorus' });
    expect(changes()).toBeGreaterThan(0);
  });

  it('keeps cue notes across a restart', () => {
    const store = new MemoryPersistence();
    const first = makeModel(store).model;
    const itemId = first.operatorView().outline[0]?.itemId ?? '';
    first.dispatch({ type: 'setlist/cue', itemId, cue: 'Hold on the chorus' });
    const second = makeModel(store).model;
    expect(second.operatorView().outline[0]?.cue).toBe('Hold on the chorus');
  });

  it('handles clear and live commands', () => {
    const { model } = makeModel();
    model.dispatch({ type: 'jump', itemIndex: 0, sectionIndex: 1 });
    model.dispatch({ type: 'clear' });
    expect(model.projectorView()).toMatchObject({ kind: 'clear' });
    model.dispatch({ type: 'live' });
    expect(model.projectorView()).toMatchObject({ kind: 'lyrics', sectionLabel: 'Verse 2' });
  });

  it('refuses a song with no lyrics', () => {
    const { model } = makeModel();
    expect(model.dispatch(song('Empty', '   \n\n'))).toMatch(/no lyrics/);
    expect(model.snapshot().songs).toHaveLength(1);
  });

  it('edits a song in place and removes a deleted song from every service', () => {
    const { model } = makeModel();
    const id = model.snapshot().songs[0]?.id ?? '';
    model.dispatch({ type: 'song/save', id, title: 'Amazing Grace (edited)', source: AMAZING_GRACE_PLAIN, background: null });
    expect(model.snapshot().songs).toHaveLength(1);
    expect(model.getEditable(id)?.title).toBe('Amazing Grace (edited)');
    model.dispatch({ type: 'service/duplicate', id: model.snapshot().currentServiceId });
    model.dispatch({ type: 'song/delete', id });
    expect(model.operatorView().outline).toEqual([]);
    for (const s of model.snapshot().services) expect(s.itemCount).toBe(0);
    expect(() => model.dispatch({ type: 'next' })).not.toThrow();
  });

  it('imports a file, using the file name when the text has no title', () => {
    const { model } = makeModel();
    expect(model.importSource(AMAZING_GRACE_PLAIN, 'my-file')).toBeNull();
    expect(model.snapshot().songs.map((s) => s.title)).toContain('my-file');
    expect(model.importSource(BE_THOU_MY_VISION_CHORDPRO, 'ignored')).toBeNull();
    expect(model.snapshot().songs.map((s) => s.title)).toContain('Be Thou My Vision');
  });

  it('resumes the position after a restart but starts on the logo', () => {
    const store = new MemoryPersistence();
    const first = makeModel(store).model;
    first.dispatch({ type: 'jump', itemIndex: 0, sectionIndex: 2 });
    first.flush();
    const view = makeModel(store).model.operatorView();
    expect(view.mode).toBe('logo');
    expect(view.current?.sectionLabel).toBe('Verse 3');
  });

  describe('delayed saving of the position', () => {
    afterEach(() => vi.useRealTimers());
    it('writes the position about a second after moving, not on every press', () => {
      vi.useFakeTimers();
      const store = new MemoryPersistence();
      const { model } = makeModel(store);
      const before = store.saves;
      model.dispatch({ type: 'next' });
      model.dispatch({ type: 'next' });
      expect(store.saves).toBe(before);
      vi.advanceTimersByTime(1100);
      expect(store.saves).toBe(before + 1);
    });
  });

  it('keeps working if saving fails', () => {
    const broken: Persistence = {
      load: () => null,
      save: () => {
        throw new Error('disk full');
      }
    };
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { model } = makeModel(broken);
    expect(() => model.dispatch({ type: 'next' })).not.toThrow();
    spy.mockRestore();
  });
});

describe('AppModel: notice, reading, welcome and closing items', () => {
  it('adds, plays, edits and keeps them', () => {
    const store = new MemoryPersistence();
    const { model } = makeModel(store);
    model.dispatch({ type: 'item/add', draft: { kind: 'welcome' }, background: null });
    model.dispatch({ type: 'item/add', draft: { kind: 'notice', title: 'Youth night', body: 'Friday at 7pm.' }, background: null });
    model.dispatch({ type: 'item/add', draft: { kind: 'reading', reference: 'Psalm 46:1', text: 'God is our refuge and strength.' }, background: null });
    model.dispatch({ type: 'item/add', draft: { kind: 'closing', text: 'God bless you.' }, background: null });
    const outline = model.operatorView().outline;
    expect(outline.map((o) => o.itemKind)).toEqual(['song', 'welcome', 'notice', 'reading', 'closing']);

    const notice = outline[2];
    if (!notice) throw new Error('no notice');
    model.dispatch({ type: 'jump', itemIndex: 2, sectionIndex: 1 });
    expect(model.projectorView()).toMatchObject({ kind: 'lyrics', lines: ['Friday at 7pm.'] });

    model.dispatch({ type: 'item/update', itemId: notice.itemId, draft: { kind: 'notice', title: 'Youth night', body: 'Saturday at 6pm.' }, background: null });
    model.dispatch({ type: 'jump', itemIndex: 2, sectionIndex: 1 });
    expect(model.projectorView()).toMatchObject({ lines: ['Saturday at 6pm.'] });

    const again = makeModel(store).model;
    expect(again.operatorView().outline.map((o) => o.itemKind)).toEqual(['song', 'welcome', 'notice', 'reading', 'closing']);
    expect(again.getItem(notice.itemId)).toMatchObject({ kind: 'notice', body: 'Saturday at 6pm.' });
  });

  it('shows the edited welcome text and picture on the logo screen and the welcome item', () => {
    const { model } = makeModel();
    model.dispatch({ type: 'settings/welcome', welcome: { text: 'Welcome to Hope\nSunday 10am', image: 'abc-123.png' } });
    // The app starts on the logo screen already.
    expect(model.projectorView()).toMatchObject({ kind: 'logo', lines: ['Welcome to Hope', 'Sunday 10am'], image: 'abc-123.png' });
    model.dispatch({ type: 'settings/welcome', welcome: { text: '', image: '../../evil.png' } });
    expect(model.projectorView()).toMatchObject({ kind: 'logo', lines: ['Welcome'], image: null });
    expect(model.appSettings().welcome.image).toBeNull();
  });
});

describe('AppModel: backgrounds', () => {
  it('uses the item background, then the song background, then the default', () => {
    const { model } = makeModel();
    const id = model.snapshot().songs[0]?.id ?? '';
    const itemId = model.operatorView().outline[0]?.itemId ?? '';
    const base = (): string | undefined => {
      const v = model.projectorView();
      return v.kind === 'lyrics' ? v.style.base : undefined;
    };
    model.dispatch({ type: 'jump', itemIndex: 0, sectionIndex: 0 });
    expect(base()).toContain('linear-gradient');

    model.dispatch({ type: 'settings/background', background: { kind: 'color', color: '#223344' } });
    expect(base()).toBe('#223344');

    model.dispatch({ type: 'song/save', id, title: 'Amazing Grace', source: AMAZING_GRACE_PLAIN, background: { kind: 'color', color: '#334455' } });
    expect(base()).toBe('#334455');
    expect(model.getEditable(id)?.background).toEqual({ kind: 'color', color: '#334455' });

    model.dispatch({ type: 'item/update', itemId, draft: null, background: { kind: 'color', color: '#445566' } });
    expect(base()).toBe('#445566');

    model.dispatch({ type: 'item/update', itemId, draft: null, background: null });
    expect(base()).toBe('#334455');
  });

  it('ignores malformed backgrounds', () => {
    const { model } = makeModel();
    const before = model.appSettings().defaultBackground;
    model.dispatch({ type: 'settings/background', background: { kind: 'color', color: 'red; background: url(x)' } });
    expect(model.appSettings().defaultBackground).toEqual(before);
    model.dispatch({ type: 'settings/background', background: { kind: 'image', file: '../secret.png', maxLuminance: 0.5 } });
    expect(model.appSettings().defaultBackground).toEqual(before);
  });

  it('shows the default background on clear and logo', () => {
    const { model } = makeModel();
    model.dispatch({ type: 'settings/background', background: { kind: 'color', color: '#102030' } });
    expect(model.projectorView()).toMatchObject({ kind: 'logo', style: { base: '#102030' } });
  });
});

describe('AppModel: saved services', () => {
  it('creates, renames, redates, duplicates, opens and deletes', () => {
    const { model } = makeModel();
    const first = model.snapshot().currentServiceId;

    model.dispatch({ type: 'service/new', title: 'Carols', date: '2026-12-20' });
    const snap = model.snapshot();
    expect(snap.services.map((s) => s.title)).toEqual(['Carols', 'Sunday Service']);
    expect(snap.serviceTitle).toBe('Carols');
    expect(model.operatorView().outline).toEqual([]);

    expect(model.dispatch({ type: 'service/date', id: snap.currentServiceId, date: '2026-02-31' })).toMatch(/valid date/);
    model.dispatch({ type: 'service/rename', id: first, title: '  Morning  ' });
    model.dispatch({ type: 'service/date', id: first, date: '2026-12-13' });
    expect(model.snapshot().services.find((s) => s.id === first)).toMatchObject({ title: 'Morning', date: '2026-12-13' });

    model.dispatch({ type: 'service/duplicate', id: first });
    expect(model.snapshot().services).toHaveLength(3);
    const copy = model.snapshot().services.find((s) => s.title === 'Morning (copy)');
    expect(copy?.itemCount).toBe(1);

    model.dispatch({ type: 'service/open', id: first });
    expect(model.snapshot().currentServiceId).toBe(first);
    expect(model.operatorView().outline).toHaveLength(1);
    expect(model.dispatch({ type: 'service/open', id: 'nope' })).toMatch(/could not be found/);

    model.dispatch({ type: 'service/delete', id: first });
    expect(model.snapshot().services).toHaveLength(2);
    expect(model.snapshot().currentServiceId).not.toBe(first);
  });

  it('never deletes the last service', () => {
    const { model } = makeModel();
    expect(model.dispatch({ type: 'service/delete', id: model.snapshot().currentServiceId })).toMatch(/at least one/);
    expect(model.snapshot().services).toHaveLength(1);
  });

  it('keeps each service separate and remembers its place', () => {
    const store = new MemoryPersistence();
    const { model } = makeModel(store);
    const first = model.snapshot().currentServiceId;
    model.dispatch({ type: 'jump', itemIndex: 0, sectionIndex: 2 });
    model.dispatch({ type: 'service/new', title: 'Second', date: '2026-12-20' });
    model.dispatch({ type: 'item/add', draft: { kind: 'welcome' }, background: null });
    model.dispatch({ type: 'service/open', id: first });
    expect(model.operatorView().current?.sectionLabel).toBe('Verse 3');
    expect(model.operatorView().outline).toHaveLength(1);

    const reloaded = makeModel(store).model.snapshot();
    expect(reloaded.services).toHaveLength(2);
    expect(reloaded.currentServiceId).toBe(first);
  });
});

/** A model whose clock we control. */
function makeTimedModel(store: Persistence = new MemoryPersistence()): { model: AppModel; setNow: (ms: number) => void } {
  let now = NOW.getTime();
  let n = 0;
  const model = new AppModel(
    store,
    { newId: () => `t${++n}`, newToken: () => 'token-token-token', now: () => new Date(now) },
    () => undefined
  );
  return { model, setNow: (ms) => (now = ms) };
}

describe('AppModel: countdown, clock and messages', () => {
  it('runs a countdown on the screen and stops it at zero', () => {
    const { model, setNow } = makeTimedModel();
    model.dispatch({ type: 'item/add', draft: { kind: 'countdown', title: 'Starting soon', minutes: 5 }, background: null });
    const item = model.operatorView().outline.find((o) => o.itemKind === 'countdown');
    if (!item) throw new Error('no countdown');
    model.dispatch({ type: 'jump', itemIndex: item.itemIndex, sectionIndex: 0 });
    expect(model.projectorView()).toMatchObject({ lines: ['5:00', 'Starting soon'] });

    const start = NOW.getTime();
    model.dispatch({ type: 'timer/countdown', itemId: item.itemId, op: 'start' });
    setNow(start + 61_000);
    expect(model.projectorView()).toMatchObject({ lines: ['3:59', 'Starting soon'] });
    expect(model.tick()).toBe(true);

    model.dispatch({ type: 'timer/countdown', itemId: item.itemId, op: 'pause' });
    setNow(start + 600_000);
    expect(model.projectorView()).toMatchObject({ lines: ['3:59', 'Starting soon'] });
    expect(model.tick()).toBe(false);

    model.dispatch({ type: 'timer/countdown', itemId: item.itemId, op: 'start' });
    setNow(start + 600_000 + 300_000);
    expect(model.tick()).toBe(true); // runs out and settles
    expect(model.projectorView()).toMatchObject({ lines: ['0:00', 'Starting soon'] });
    expect(model.tick()).toBe(false);

    model.dispatch({ type: 'timer/countdown', itemId: item.itemId, op: 'reset' });
    expect(model.projectorView()).toMatchObject({ lines: ['5:00', 'Starting soon'] });
    expect(model.dispatch({ type: 'timer/countdown', itemId: 'nope', op: 'start' })).toMatch(/could not be found/);
  });

  it('starts the service clock on the first live slide, and keeps it with the service across a restart', () => {
    const store = new MemoryPersistence();
    const { model, setNow } = makeTimedModel(store);
    expect(model.snapshot().timers.clock.startedAt).toBeNull();
    model.dispatch({ type: 'next' });
    const startedAt = model.snapshot().timers.clock.startedAt;
    expect(startedAt).toBe(NOW.getTime());
    setNow(NOW.getTime() + 5000);
    model.dispatch({ type: 'timer/clock', op: 'pause' });
    expect(model.snapshot().timers.clock.elapsedMs).toBe(5000);
    model.dispatch({ type: 'timer/clock', op: 'planned', minutes: 90 });

    const again = makeTimedModel(store).model.snapshot().timers.clock;
    expect(again.elapsedMs).toBe(5000);
    expect(again.plannedMin).toBe(90);
    model.dispatch({ type: 'timer/clock', op: 'reset' });
    expect(model.snapshot().timers.clock.elapsedMs).toBe(0);
  });

  it('shows and hides a quick message over the slides', () => {
    const { model } = makeModel();
    const messages = model.appSettings().messages;
    expect(messages.length).toBeGreaterThan(0);
    const first = messages[0];
    if (!first) throw new Error('no message');
    model.dispatch({ type: 'next' });
    expect(model.projectorView()).toMatchObject({ kind: 'lyrics', message: null });
    model.dispatch({ type: 'message/show', id: first.id });
    expect(model.projectorView()).toMatchObject({ message: first.text });
    model.dispatch({ type: 'blank' });
    expect(model.projectorView()).toEqual({ kind: 'blank' });
    model.dispatch({ type: 'message/show', id: null });
    model.dispatch({ type: 'settings/messages', messages: [{ id: '', text: '  New message  ' }, { id: 'x', text: '   ' }] });
    expect(model.appSettings().messages.map((m) => m.text)).toEqual(['New message']);
    expect(model.snapshot().activeMessageId).toBeNull();
  });

  it('keeps a media library and removes entries', () => {
    const { model } = makeModel();
    model.addMedia({ kind: 'image', file: 'abc-1.png', name: 'Valley dusk', maxLuminance: 0.4 });
    model.addMedia({ kind: 'image', file: 'abc-1.png', name: 'Duplicate', maxLuminance: 0.4 });
    expect(model.appSettings().media).toEqual([{ kind: 'image', file: 'abc-1.png', name: 'Valley dusk', maxLuminance: 0.4 }]);
    model.dispatch({ type: 'media/remove', file: 'abc-1.png' });
    expect(model.appSettings().media).toEqual([]);
  });
});

describe('AppModel: Reflow and chords', () => {
  it('changes lines per slide for one song, keeps it after a restart, and can go back to the default', () => {
    const store = new MemoryPersistence();
    const { model } = makeModel(store);
    const eight = Array.from({ length: 8 }, (_, i) => `Line ${i + 1}`).join('\n');
    model.dispatch(song('Long Song', eight));
    const saved = model.snapshot().songs.find((s) => s.title === 'Long Song');
    if (!saved) throw new Error('missing song');
    model.dispatch({ type: 'setlist/add', songId: saved.id });
    const slides = (): number => model.operatorView().outline.find((o) => o.songId === saved.id)?.slideCount ?? 0;
    expect(slides()).toBe(2);

    model.dispatch({ type: 'song/reflow', id: saved.id, maxLines: 2 });
    expect(slides()).toBe(4);
    expect(model.getEditable(saved.id)?.maxLines).toBe(2);
    expect(makeModel(store).model.operatorView().outline.find((o) => o.songId === saved.id)?.slideCount).toBe(4);

    // Editing the text keeps the chosen setting.
    model.dispatch({ type: 'song/save', id: saved.id, title: 'Long Song', source: `${eight}\nLine 9`, background: null });
    expect(model.getEditable(saved.id)?.maxLines).toBe(2);

    model.dispatch({ type: 'history/undo' });
    model.dispatch({ type: 'song/reflow', id: saved.id, maxLines: null });
    expect(model.getEditable(saved.id)?.maxLines).toBeNull();
    expect(slides()).toBe(2);
    expect(model.dispatch({ type: 'song/reflow', id: 'nope', maxLines: 3 })).toMatch(/could not be found/);
  });

  it('shows chords on the stage view only when the chords setting is on', () => {
    const { model } = makeModel();
    model.dispatch(song('Chord Song', '{title: Chord Song}\nVerse 1\nBe [D]Thou my [G]Vision\nOh [A]Lord'));
    const id = model.snapshot().songs.find((s) => s.title === 'Chord Song')?.id ?? '';
    model.dispatch({ type: 'setlist/add', songId: id });
    model.dispatch({ type: 'jump', itemIndex: 1, sectionIndex: 0 });
    expect(model.stageView().chords).toBeNull();
    model.dispatch({ type: 'settings/chords', show: true });
    expect(model.appSettings().showChords).toBe(true);
    expect(model.stageView().chords?.[0]).toEqual([
      { at: 3, name: 'D' },
      { at: 11, name: 'G' }
    ]);
    // The projector never gets chords as chords: the audience sees plain lyrics.
    expect(model.projectorView()).toMatchObject({ lines: ['Be Thou my Vision', 'Oh Lord'] });
    model.dispatch({ type: 'jump', itemIndex: 0, sectionIndex: 0 });
    expect(model.stageView().chords).toBeNull();
  });
});

describe('AppModel: reordering', () => {
  it('moves setlist items to a position and slides within a song, for this service only', () => {
    const { model } = makeModel();
    model.dispatch(song('Be Thou My Vision', BE_THOU_MY_VISION_CHORDPRO));
    const vision = model.snapshot().songs.find((s) => s.title === 'Be Thou My Vision');
    if (!vision) throw new Error('missing song');
    model.dispatch({ type: 'setlist/add', songId: vision.id });
    const ids = model.operatorView().outline.map((o) => o.itemId);
    model.dispatch({ type: 'setlist/reorder', itemId: ids[1] ?? '', toIndex: 0 });
    expect(model.operatorView().outline.map((o) => o.title)).toEqual(['Be Thou My Vision', 'Amazing Grace']);

    const itemId = model.operatorView().outline[0]?.itemId ?? '';
    model.dispatch({ type: 'item/slideMove', itemId, from: 3, to: 0 }); // the last chorus to the front
    model.dispatch({ type: 'jump', itemIndex: 0, sectionIndex: 0 });
    expect(model.operatorView().song?.slides.map((s) => s.short)).toEqual(['C', 'V1', 'C', 'V2']);
    expect(model.operatorView().song?.customOrder).toBe(true);
    expect(model.dispatch({ type: 'item/slideMove', itemId: ids[0] ?? '', from: 0, to: 1 })).toBeNull();

    model.dispatch({ type: 'item/slideReset', itemId });
    expect(model.operatorView().song?.slides.map((s) => s.short)).toEqual(['V1', 'C', 'V2', 'C']);
    expect(model.operatorView().song?.customOrder).toBe(false);

    // Moving a slide away and straight back leaves no custom order behind.
    model.dispatch({ type: 'item/slideMove', itemId, from: 0, to: 2 });
    expect(model.operatorView().song?.customOrder).toBe(true);
    model.dispatch({ type: 'item/slideMove', itemId, from: 2, to: 0 });
    expect(model.operatorView().song?.customOrder).toBe(false);
  });

  it('repeats or leaves out a slide for this service, and duplicates a whole item', () => {
    const { model } = makeModel();
    const itemId = model.operatorView().outline[0]?.itemId ?? '';
    model.dispatch({ type: 'jump', itemIndex: 0, sectionIndex: 0 });
    const before = model.operatorView().song?.slides.map((s) => s.short) ?? [];
    expect(before.length).toBeGreaterThan(1);

    model.dispatch({ type: 'item/slideDuplicate', itemId, index: 0 });
    const after = model.operatorView().song?.slides.map((s) => s.short) ?? [];
    expect(after).toEqual([before[0], ...before]);
    expect(model.operatorView().song?.customOrder).toBe(true);

    model.dispatch({ type: 'item/slideRemove', itemId, index: 0 });
    expect(model.operatorView().song?.slides.map((s) => s.short)).toEqual(before);
    expect(model.operatorView().song?.customOrder).toBe(false);

    // Out of range does nothing, and the last slide can never be removed.
    model.dispatch({ type: 'item/slideRemove', itemId, index: 99 });
    expect(model.operatorView().song?.slides.length).toBe(before.length);
    for (let i = 0; i < before.length + 3; i++) model.dispatch({ type: 'item/slideRemove', itemId, index: 0 });
    expect(model.operatorView().song?.slides.length).toBe(1);

    const count = model.operatorView().outline.length;
    model.dispatch({ type: 'setlist/duplicate', itemId });
    const outline = model.operatorView().outline;
    expect(outline.length).toBe(count + 1);
    expect(outline[1]?.title).toBe(outline[0]?.title);
    expect(outline[1]?.itemId).not.toBe(outline[0]?.itemId);
    model.dispatch({ type: 'history/undo' });
    expect(model.operatorView().outline.length).toBe(count);
  });

  it('refuses to reorder slides of an item that is not a song', () => {
    const { model } = makeModel();
    model.dispatch({ type: 'item/add', draft: { kind: 'notice', title: 'T', body: 'B' }, background: null });
    const notice = model.operatorView().outline.find((o) => o.itemKind === 'notice');
    expect(model.dispatch({ type: 'item/slideMove', itemId: notice?.itemId ?? '', from: 0, to: 1 })).toMatch(/Only song slides/);
  });
});

describe('AppModel: undo and redo', () => {
  it('undoes and redoes setlist and song edits, but not moving between slides', () => {
    const { model } = makeModel();
    expect(model.snapshot().canUndo).toBe(false);
    expect(model.dispatch({ type: 'history/undo' })).toMatch(/Nothing to undo/);

    model.dispatch({ type: 'next' });
    expect(model.snapshot().canUndo).toBe(false);

    model.dispatch({ type: 'item/add', draft: { kind: 'welcome' }, background: null });
    model.dispatch({ type: 'item/add', draft: { kind: 'closing', text: 'Bye' }, background: null });
    expect(model.operatorView().outline).toHaveLength(3);
    expect(model.snapshot().canUndo).toBe(true);

    model.dispatch({ type: 'history/undo' });
    expect(model.operatorView().outline).toHaveLength(2);
    expect(model.snapshot().canRedo).toBe(true);
    model.dispatch({ type: 'history/undo' });
    expect(model.operatorView().outline).toHaveLength(1);
    model.dispatch({ type: 'history/redo' });
    expect(model.operatorView().outline).toHaveLength(2);
    model.dispatch({ type: 'item/add', draft: { kind: 'welcome' }, background: null });
    expect(model.snapshot().canRedo).toBe(false);
  });

  it('undoes a deleted song and a song edit', () => {
    const { model } = makeModel();
    const id = model.snapshot().songs[0]?.id ?? '';
    model.dispatch({ type: 'song/save', id, title: 'Renamed', source: AMAZING_GRACE_PLAIN, background: null });
    expect(model.getEditable(id)?.title).toBe('Renamed');
    model.dispatch({ type: 'history/undo' });
    expect(model.getEditable(id)?.title).toBe('Amazing Grace');

    model.dispatch({ type: 'song/delete', id });
    expect(model.snapshot().songs).toHaveLength(0);
    expect(model.operatorView().outline).toHaveLength(0);
    model.dispatch({ type: 'history/undo' });
    expect(model.snapshot().songs).toHaveLength(1);
    expect(model.operatorView().outline).toHaveLength(1);
  });

  it('forgets history when another service is opened', () => {
    const { model } = makeModel();
    model.dispatch({ type: 'item/add', draft: { kind: 'welcome' }, background: null });
    expect(model.snapshot().canUndo).toBe(true);
    model.dispatch({ type: 'service/new', title: 'Other', date: '2026-12-20' });
    expect(model.snapshot().canUndo).toBe(false);
  });
});

describe('AppModel: video loops', () => {
  it('accepts a loop as the default background, keeps it in the bin, and refuses bad file names', () => {
    const { model } = makeModel();
    model.addMedia({ kind: 'video', file: 'abc-1.webm', poster: 'abc-1-poster.jpg', name: 'Loop one', maxLuminance: 0.3 });
    expect(model.appSettings().media).toEqual([{ kind: 'video', file: 'abc-1.webm', poster: 'abc-1-poster.jpg', name: 'Loop one', maxLuminance: 0.3 }]);

    model.dispatch({ type: 'settings/background', background: { kind: 'video', file: 'abc-1.webm', poster: 'abc-1-poster.jpg', maxLuminance: 0.3 } });
    expect(model.appSettings().defaultBackground).toMatchObject({ kind: 'video', file: 'abc-1.webm' });
    expect(model.projectorView()).toMatchObject({ style: { video: 'abc-1.webm', image: 'abc-1-poster.jpg' } });

    const before = model.appSettings().defaultBackground;
    model.dispatch({ type: 'settings/background', background: { kind: 'video', file: '../../evil.webm', poster: null, maxLuminance: 0.3 } });
    model.dispatch({ type: 'settings/background', background: { kind: 'video', file: 'abc-1.png', poster: null, maxLuminance: 0.3 } });
    model.dispatch({ type: 'settings/background', background: { kind: 'video', file: 'abc-1.webm', poster: '../p.jpg', maxLuminance: 0.3 } });
    expect(model.appSettings().defaultBackground).toEqual(before);

    // A video can never be the welcome slide picture.
    model.dispatch({ type: 'settings/welcome', welcome: { text: 'Hi', image: 'abc-1.webm' } });
    expect(model.appSettings().welcome.image).toBeNull();
  });

  it('keeps loops across a restart, and treats older media entries as pictures', () => {
    const store = new MemoryPersistence();
    const first = makeModel(store).model;
    first.addMedia({ kind: 'video', file: 'v-1.mp4', name: 'No poster', maxLuminance: 0.2 });
    first.dispatch({ type: 'settings/background', background: { kind: 'video', file: 'v-1.mp4', poster: null, maxLuminance: 0.2 } });
    const again = makeModel(store).model;
    expect(again.appSettings().media[0]).toMatchObject({ kind: 'video', file: 'v-1.mp4' });
    expect(again.appSettings().defaultBackground).toMatchObject({ kind: 'video', poster: null });

    const migrated = parseStoredData(
      { songs: [], services: [], settings: { media: [{ file: 'old-1.png', name: 'Old', maxLuminance: 0.4 }, { file: 'bad.exe', name: 'x', maxLuminance: 0.4 }] } },
      loadDeps
    );
    expect(migrated?.settings.media).toEqual([{ kind: 'image', file: 'old-1.png', name: 'Old', maxLuminance: 0.4 }]);
  });
});
describe('AppModel: sharing a screen or window', () => {
  const start = { type: 'share/start', sourceId: 'window:55:0', name: ' Hymn video - Chrome ', audio: true } as const;

  it('starts a share, takes it, and lets the audience screen go back to the slide', () => {
    const { model } = makeModel();
    expect(model.shareStatus()).toEqual({ share: null, showing: false, outputDevice: null });
    expect(model.dispatch(start)).toBeNull();
    expect(model.shareStatus()).toMatchObject({ showing: true, share: { name: 'Hymn video - Chrome', audio: true, volume: 0.8 } });
    expect(model.projectorView()).toEqual({ kind: 'share', name: 'Hymn video - Chrome', audio: true });
    expect(model.snapshot().operator.mode).toBe('share');

    model.dispatch({ type: 'share/toggle' }); // hide it, keep it running
    expect(model.shareStatus().showing).toBe(false);
    expect(model.projectorView().kind).not.toBe('share');
    expect(model.shareStatus().share).not.toBeNull();
    model.dispatch({ type: 'share/toggle' });
    expect(model.projectorView().kind).toBe('share');
  });

  it('lets blank, logo and clear cover the share, and next moves on to the slides', () => {
    const { model } = makeModel();
    model.dispatch(start);
    for (const cover of ['blank', 'logo', 'clear'] as const) {
      model.dispatch({ type: cover });
      expect(model.projectorView().kind, cover).toBe(cover);
      expect(model.shareStatus().showing, cover).toBe(false);
      expect(model.shareStatus().share, cover).not.toBeNull(); // the capture keeps running underneath
      model.dispatch({ type: 'share/toggle' }); // take it again
      expect(model.projectorView().kind, cover).toBe('share');
    }
    model.dispatch({ type: 'next' });
    expect(model.projectorView().kind).toBe('lyrics');
    expect(model.shareStatus().share).not.toBeNull();
  });

  it('stops cleanly, and an ended capture puts the slide back with a message', () => {
    const { model } = makeModel();
    model.dispatch(start);
    model.dispatch({ type: 'share/stop' });
    expect(model.shareStatus()).toEqual({ share: null, showing: false, outputDevice: null });
    expect(model.snapshot().operator.mode).toBe('live');

    model.dispatch(start);
    const problem = model.dispatch({ type: 'share/ended', reason: 'The shared window was closed.' });
    expect(problem).toBe('The shared window was closed.');
    expect(model.shareStatus().share).toBeNull();
    expect(model.projectorView().kind).not.toBe('share');
    expect(model.dispatch({ type: 'share/ended', reason: '  ' })).toBe('The shared screen ended.');
  });

  it('does nothing without a share, rejects odd ids, and limits volume', () => {
    const { model } = makeModel();
    expect(model.dispatch({ type: 'share/toggle' })).toMatch(/Nothing is being shared/);
    expect(model.dispatch({ type: 'share/start', sourceId: '../../etc', name: 'x', audio: false })).toMatch(/cannot be shared/);
    expect(model.shareStatus().share).toBeNull();
    model.dispatch({ type: 'share/volume', volume: 0.5 }); // ignored: nothing is shared
    model.dispatch(start);
    model.dispatch({ type: 'share/volume', volume: 5 });
    expect(model.shareStatus().share?.volume).toBe(1);
    model.dispatch({ type: 'share/audio', audio: false });
    expect(model.shareStatus().share?.audio).toBe(false);
    expect(model.projectorView()).toEqual({ kind: 'share', name: 'Hymn video - Chrome', audio: false });
  });

  it('is never saved: a restart starts without a share', () => {
    const store = new MemoryPersistence();
    const first = makeModel(store).model;
    first.dispatch(start);
    first.flush();
    const again = makeModel(store).model;
    expect(again.shareStatus().share).toBeNull();
    expect(again.snapshot().operator.mode).toBe('logo');
  });
});
describe('AppModel: background music', () => {
  const track = { kind: 'audio', file: 'song-1.mp3', name: 'Quiet piano', durationMs: 180000, maxLuminance: 0 } as const;
  const loaded = (): ReturnType<typeof makeModel>['model'] => {
    const { model } = makeModel();
    model.addMedia(track);
    return model;
  };

  it('plays a track, pauses, resumes, stops with a rewind, and loops', () => {
    const model = loaded();
    expect(model.audioStatus()).toEqual({ audio: null, device: null });
    expect(model.dispatch({ type: 'audio/play', file: 'song-1.mp3' })).toBeNull();
    const first = model.audioStatus().audio;
    expect(first).toMatchObject({ file: 'song-1.mp3', name: 'Quiet piano', durationMs: 180000, playing: true, loop: false });

    model.dispatch({ type: 'audio/toggle' });
    expect(model.audioStatus().audio?.playing).toBe(false);
    expect(model.audioStatus().audio?.nonce).toBe(first?.nonce); // pausing keeps the place
    model.dispatch({ type: 'audio/toggle' });
    expect(model.audioStatus().audio?.playing).toBe(true);

    model.dispatch({ type: 'audio/loop', loop: true });
    model.dispatch({ type: 'audio/volume', volume: 9 });
    expect(model.audioStatus().audio).toMatchObject({ loop: true, volume: 1 });

    model.dispatch({ type: 'audio/stop' });
    const stopped = model.audioStatus().audio;
    expect(stopped?.playing).toBe(false);
    expect(stopped?.nonce).toBeGreaterThan(first?.nonce ?? 0); // a new nonce tells the player to go back to the start
  });

  it('keeps the volume and repeat choice when another track starts, and refuses unknown tracks', () => {
    const model = loaded();
    model.addMedia({ kind: 'audio', file: 'song-2.wav', name: 'Second', durationMs: 1000, maxLuminance: 0 });
    model.dispatch({ type: 'audio/play', file: 'song-1.mp3' });
    model.dispatch({ type: 'audio/volume', volume: 0.3 });
    model.dispatch({ type: 'audio/loop', loop: true });
    model.dispatch({ type: 'audio/play', file: 'song-2.wav' });
    expect(model.audioStatus().audio).toMatchObject({ file: 'song-2.wav', volume: 0.3, loop: true, playing: true });
    expect(model.dispatch({ type: 'audio/play', file: 'nope.mp3' })).toMatch(/could not be found/);
    expect(model.dispatch({ type: 'audio/play', file: 'song-1.mp4' })).toMatch(/could not be found/);
    expect(model.audioStatus().audio?.file).toBe('song-2.wav'); // a bad request changes nothing
  });

  it('says so when there is nothing to play, and ignores controls with no track', () => {
    const { model } = makeModel();
    expect(model.dispatch({ type: 'audio/toggle' })).toMatch(/No track is loaded/);
    for (const a of [{ type: 'audio/stop' }, { type: 'audio/volume', volume: 0.5 }, { type: 'audio/loop', loop: true }] as const) {
      expect(model.dispatch(a)).toBeNull();
    }
    expect(model.audioStatus().audio).toBeNull();
  });

  it('handles the player reporting the end of a track or a failure', () => {
    const model = loaded();
    model.dispatch({ type: 'audio/play', file: 'song-1.mp3' });
    const before = model.audioStatus().audio?.nonce ?? 0;
    expect(model.dispatch({ type: 'audio/ended', reason: null })).toBeNull(); // a normal finish is not a problem
    expect(model.audioStatus().audio).toMatchObject({ playing: false });
    expect(model.audioStatus().audio?.nonce).toBeGreaterThan(before);
    model.dispatch({ type: 'audio/play', file: 'song-1.mp3' });
    expect(model.dispatch({ type: 'audio/ended', reason: 'That track could not be played.' })).toBe('That track could not be played.');
    expect(model.dispatch({ type: 'audio/ended', reason: '  ' })).toBe('The track could not be played.');
  });

  it('forgets a removed track, remembers the output device, and never saves what is playing', () => {
    const store = new MemoryPersistence();
    const first = makeModel(store).model;
    first.addMedia(track);
    first.dispatch({ type: 'audio/play', file: 'song-1.mp3' });
    first.dispatch({ type: 'audio/device', device: { id: 'abc123', label: 'Headphones' } });
    expect(first.audioStatus().device).toBe('abc123');
    expect(first.shareStatus().outputDevice).toBe('abc123'); // shared sound uses the same speakers
    first.flush();

    const again = makeModel(store).model;
    expect(again.audioStatus()).toEqual({ audio: null, device: 'abc123' });
    expect(again.appSettings().media).toEqual([{ ...track }]);
    expect(again.appSettings().audioDevice).toEqual({ id: 'abc123', label: 'Headphones' });
    again.dispatch({ type: 'audio/device', device: null });
    expect(again.audioStatus().device).toBeNull();

    again.dispatch({ type: 'audio/play', file: 'song-1.mp3' });
    again.dispatch({ type: 'media/remove', file: 'song-1.mp3' });
    expect(again.audioStatus().audio).toBeNull();
  });

  it('never lets an audio file be used as a picture', () => {
    const model = loaded();
    model.dispatch({ type: 'settings/welcome', welcome: { text: 'Hi', image: 'song-1.mp3' } });
    expect(model.appSettings().welcome.image).toBeNull();
    const before = model.appSettings().defaultBackground;
    model.dispatch({ type: 'settings/background', background: { kind: 'image', file: 'song-1.mp3', maxLuminance: 0.2 } });
    expect(model.appSettings().defaultBackground).toEqual(before);
  });
});

describe('AppModel: props over the slides', () => {
  const nameBar = { id: '', kind: 'text', name: 'Guest', title: 'Anna Lee', subtitle: 'Youth leader', image: null, position: 'bottom-left', size: 35 } as const;

  it('starts with a sample prop, shows one at a time, and hides it with blank', () => {
    const { model } = makeModel();
    const sample = model.appSettings().props[0];
    expect(sample?.kind).toBe('text');
    model.dispatch({ type: 'next' });
    expect(model.projectorView()).toMatchObject({ kind: 'lyrics', prop: null });

    model.dispatch({ type: 'prop/show', id: sample?.id ?? '' });
    expect(model.snapshot().activePropId).toBe(sample?.id);
    expect(model.projectorView()).toMatchObject({ prop: { kind: 'text', title: sample?.title, position: 'bottom-left' } });
    model.dispatch({ type: 'clear' });
    expect(model.projectorView()).toMatchObject({ kind: 'clear', prop: { kind: 'text' } }); // the prop stays over a cleared slide
    model.dispatch({ type: 'blank' });
    expect(model.projectorView()).toEqual({ kind: 'blank' }); // blank hides everything
    model.dispatch({ type: 'blank' });
    model.dispatch({ type: 'prop/show', id: null });
    expect(model.projectorView()).toMatchObject({ prop: null });
    model.dispatch({ type: 'prop/show', id: 'missing' });
    expect(model.snapshot().activePropId).toBeNull();
  });

  it('adds, edits and deletes props, and keeps them after a restart', () => {
    const store = new MemoryPersistence();
    const { model } = makeModel(store);
    model.dispatch({ type: 'prop/save', prop: nameBar });
    const added = model.appSettings().props.find((p) => p.title === 'Anna Lee');
    expect(added).toMatchObject({ name: 'Guest', size: 35 });
    expect(added?.id).not.toBe('');

    model.dispatch({ type: 'prop/save', prop: { ...nameBar, id: added?.id ?? '', title: 'Anna Lee-Smith', size: 999 } });
    const edited = model.appSettings().props.filter((p) => p.name === 'Guest');
    expect(edited).toHaveLength(1);
    expect(edited[0]).toMatchObject({ title: 'Anna Lee-Smith', size: 60 });

    model.dispatch({ type: 'prop/show', id: added?.id ?? '' });
    expect(makeModel(store).model.appSettings().props.some((p) => p.title === 'Anna Lee-Smith')).toBe(true);
    expect(makeModel(store).model.snapshot().activePropId).toBeNull(); // a prop never shows by itself after a restart

    model.dispatch({ type: 'prop/delete', id: added?.id ?? '' });
    expect(model.snapshot().activePropId).toBeNull();
    expect(model.appSettings().props.some((p) => p.name === 'Guest')).toBe(false);
  });

  it('refuses props that make no sense, and limits how many there are', () => {
    const { model } = makeModel();
    expect(model.dispatch({ type: 'prop/save', prop: { ...nameBar, title: '', subtitle: '' } })).toMatch(/needs some words/);
    expect(model.dispatch({ type: 'prop/save', prop: { ...nameBar, kind: 'logo', image: null } })).toMatch(/needs some words/);
    expect(model.dispatch({ type: 'prop/save', prop: { ...nameBar, kind: 'logo', image: '../evil.png' } })).toMatch(/needs some words/);
    for (let i = 0; i < 40; i++) model.dispatch({ type: 'prop/save', prop: { ...nameBar, title: `Person ${i}` } });
    expect(model.appSettings().props.length).toBeLessThanOrEqual(30);
    expect(model.dispatch({ type: 'prop/save', prop: nameBar })).toMatch(/too many props/);
    // Editing an existing prop still works when the list is full.
    const first = model.appSettings().props[0];
    expect(model.dispatch({ type: 'prop/save', prop: { ...nameBar, id: first?.id ?? '', title: 'Changed' } })).toBeNull();
  });

  it('shows a logo prop with its picture', () => {
    const { model } = makeModel();
    model.dispatch({ type: 'prop/save', prop: { ...nameBar, kind: 'logo', image: 'logo-1.png', position: 'top-right', size: 12 } });
    const logo = model.appSettings().props.find((p) => p.kind === 'logo');
    model.dispatch({ type: 'prop/show', id: logo?.id ?? '' });
    expect(model.projectorView()).toMatchObject({ prop: { kind: 'logo', image: 'logo-1.png', position: 'top-right', size: 12, title: '' } });
  });
});
describe('persistence', () => {
  it('drops malformed entries instead of crashing', () => {
    const data = parseStoredData(
      {
        songs: [{ id: 'a', title: 'A', source: 'x' }, { id: 5 }, null],
        services: [
          {
            id: 's',
            title: 'S',
            date: 'bad',
            items: [{ id: 'i', kind: 'song', songId: 'a' }, { id: 'j', kind: 'song', songId: 'missing' }, { id: 'k', kind: 'nope' }, { id: 'l', kind: 'notice', title: 'T', body: 'B', background: { kind: 'color', color: 'bad' } }],
            cursor: { itemIndex: 'no' }
          }
        ],
        settings: { remoteToken: 'short', remotePort: 80, welcome: { text: 5, image: '../x.png' } }
      },
      loadDeps
    );
    expect(data?.songs).toHaveLength(1);
    const service = data?.services[0];
    expect(service?.items.map((i) => i.id)).toEqual(['i', 'l']);
    expect(service?.items[1]).not.toHaveProperty('background');
    expect(service?.date).toBe('2026-12-06');
    expect(service?.cursor).toEqual({ itemIndex: 0, sectionIndex: 0, slideIndex: 0 });
    expect(data?.settings.remoteToken).toBe('generated-token');
    expect(data?.settings.remotePort).toBe(8080);
    expect(data?.settings.welcome).toEqual({ text: 'Welcome', image: null });
    expect(parseStoredData('nonsense', loadDeps)).toBeNull();
  });

  it('upgrades a save file from the first version', () => {
    const data = parseStoredData(
      {
        songs: [{ id: 'a', title: 'A', source: 'x' }],
        setlist: [{ id: 'i', songId: 'a', cue: 'Hello' }],
        serviceTitle: 'Old service',
        cursor: { itemIndex: 0, sectionIndex: 1, slideIndex: 0 },
        settings: {}
      },
      loadDeps
    );
    expect(data?.services).toHaveLength(1);
    expect(data?.services[0]).toMatchObject({ id: 'migrated-id', title: 'Old service', date: '2026-12-06' });
    expect(data?.services[0]?.items[0]).toEqual({ id: 'i', kind: 'song', songId: 'a', cue: 'Hello' });
    expect(data?.currentServiceId).toBe('migrated-id');
  });

  it('writes a file, keeps a backup, and recovers from a corrupt main file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'xp-'));
    try {
      const path = join(dir, 'nested', 'library.json');
      const store = new FilePersistence(path, loadDeps);
      expect(store.load()).toBeNull();
      const { model } = makeModel(store);
      model.dispatch(song('Second', AMAZING_GRACE_PLAIN));
      model.flush();
      model.flush();
      expect(store.load()?.songs).toHaveLength(2);

      writeFileSync(path, '{ this is not json', 'utf8');
      expect(store.load()?.songs.length).toBeGreaterThan(0);
      expect(readFileSync(`${path}.bak`, 'utf8')).toContain('Second');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('AppModel: Xalt bridge', () => {
  const link = 'https://xaltteams.com/presenter/abcdefghijklmnopqrstuvwxyz012345.json';
  const entries = [
    { kind: 'item' as const, title: 'Welcome', notes: 'Pastor leads', durationMinutes: null, song: null },
    { kind: 'song' as const, title: 'Invented Hymn', notes: 'Hold the end', durationMinutes: 4, song: { title: 'Invented Hymn', writer: null, key: 'G' as const, ccli: null, chart: '[G]First line here\n[C]Second line here' } },
    { kind: 'song' as const, title: 'Amazing Grace', notes: null, durationMinutes: null, song: { title: 'amazing grace', writer: null, key: null, ccli: null, chart: 'Different words that must not replace the library song' } }
  ];
  const service = { id: 'x1', title: 'Invented Sunday', date: '2026-12-13', teamName: 'Team', entries };

  it('saves the link, hides its secret, and refuses bad links', () => {
    const { model } = makeModel();
    expect(model.dispatch({ type: 'xalt/link', link: 'http://evil.test/presenter/abcdefghijklmnopqrstuvwxyz' })).toMatch(/https/);
    expect(model.dispatch({ type: 'xalt/link', link })).toBeNull();
    expect(model.xaltLink()).toBe(link);
    expect(model.appSettings().xaltLink).not.toContain('efghijkl');
    model.dispatch({ type: 'xalt/link', link: null });
    expect(model.xaltLink()).toBeNull();
  });

  it('builds a service, keeps existing songs, and does not duplicate on a second fetch', () => {
    const { model } = makeModel();
    expect(model.dispatch({ type: 'xalt/import', service })).toBeNull();
    const snap = model.snapshot();
    expect(snap.serviceTitle).toBe('Invented Sunday');
    expect(model.operatorView().outline).toHaveLength(3);
    const titles = snap.songs.map((s) => s.title);
    expect(titles.filter((t) => t.toLowerCase() === 'amazing grace')).toHaveLength(1);
    expect(titles).toContain('Invented Hymn');
    const count = snap.services.length;
    expect(model.dispatch({ type: 'xalt/import', service })).toBeNull();
    expect(model.snapshot().services).toHaveLength(count);
    expect(model.operatorView().outline).toHaveLength(3);
  });

  it('refuses a service with nothing in it, and junk', () => {
    const { model } = makeModel();
    expect(model.dispatch({ type: 'xalt/import', service: { ...service, entries: [] } })).toMatch(/no songs/);
    expect(model.dispatch({ type: 'xalt/import', service: { ...service, date: 'soon' } })).toMatch(/could not be read/);
  });

  it('survives a restart with the link kept', () => {
    const store = new MemoryPersistence();
    const first = makeModel(store).model;
    first.dispatch({ type: 'xalt/link', link });
    first.flush();
    expect(makeModel(store).model.xaltLink()).toBe(link);
  });
});

describe('AppModel: follow along', () => {
  const lyrics = 'morning light on the quiet hill\nbirds are waking the world is still\n\ncarry me over the silver stream\nto the green fields of a waking dream';
  function setup(): AppModel {
    const { model } = makeModel();
    model.dispatch({ type: 'service/new', title: 'Follow', date: '2026-12-06' });
    model.dispatch({ type: 'song/save', id: null, title: 'Invented Dawn', source: lyrics, background: null });
    const id = model.snapshot().songs.find((s) => s.title === 'Invented Dawn')?.id ?? '';
    model.dispatch({ type: 'setlist/add', songId: id });
    model.dispatch({ type: 'jump', itemIndex: 0, sectionIndex: 0, slideIndex: 0 });
    return model;
  }
  const sung = 'morning light on the quiet hill birds are waking the world is still';
  const slideNow = (m: AppModel): number => m.operatorView().current?.songSlideNumber ?? 0;

  it('does nothing until it is switched on, and gives the engine the song words when it is', () => {
    const model = setup();
    expect(model.followStatus()).toEqual({ on: false, words: [] });
    expect(model.hear(sung, true)).toBe(false);
    expect(slideNow(model)).toBe(1);
    model.dispatch({ type: 'follow/set', on: true });
    expect(model.followStatus().on).toBe(true);
    expect(model.followStatus().words).toContain('silver');
    expect(model.snapshot().follow.phase).toBe('loading');
  });

  it('moves on when the words are sung', () => {
    const model = setup();
    model.dispatch({ type: 'follow/set', on: true });
    expect(model.hear(sung, true)).toBe(true);
    expect(slideNow(model)).toBe(2);
  });

  it('never reveals or moves slides that Blank, Logo or Clear is hiding', () => {
    for (const hide of ['blank', 'logo', 'clear'] as const) {
      const model = setup();
      model.dispatch({ type: 'follow/set', on: true });
      model.dispatch({ type: hide });
      const before = JSON.stringify(model.operatorView().current);
      expect(model.hear(sung, true), hide).toBe(false);
      expect(JSON.stringify(model.operatorView().current), hide).toBe(before);
    }
  });

  it('stops listening when switched off, and ignores bad input', () => {
    const model = setup();
    model.dispatch({ type: 'follow/set', on: true });
    model.setFollowPhase('listening', null);
    expect(model.hear('x'.repeat(5000), true)).toBe(false);
    model.dispatch({ type: 'follow/set', on: false });
    expect(model.snapshot().follow.phase).toBe('off');
    model.setFollowPhase('listening', null);
    expect(model.snapshot().follow.phase).toBe('off');
    expect(model.hear(sung, true)).toBe(false);
  });

  it('reports a microphone problem and starts again from off', () => {
    const model = setup();
    model.dispatch({ type: 'follow/set', on: true });
    model.setFollowPhase('error', 'No microphone could be used.');
    expect(model.snapshot().follow).toEqual({ phase: 'error', message: 'No microphone could be used.' });
    model.dispatch({ type: 'follow/set', on: false });
    model.dispatch({ type: 'follow/set', on: true });
    expect(model.snapshot().follow.phase).toBe('loading');
  });
});
