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
