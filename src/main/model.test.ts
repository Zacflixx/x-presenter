import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AMAZING_GRACE_PLAIN, BE_THOU_MY_VISION_CHORDPRO } from '../core/testSongs';
import { AppModel } from './model';
import { FilePersistence, parseStoredData } from './persistence';
import type { Persistence, StoredData } from './persistence';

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

function makeModel(persistence: Persistence = new MemoryPersistence()): { model: AppModel; changes: () => number } {
  let n = 0;
  let changes = 0;
  const model = new AppModel(
    persistence,
    () => `id${++n}`,
    () => 'token-token-token',
    () => {
      changes++;
    }
  );
  return { model, changes: () => changes };
}

describe('AppModel', () => {
  it('starts with a public-domain sample song in the setlist', () => {
    const { model } = makeModel();
    const snap = model.snapshot();
    expect(snap.songs.map((s) => s.title)).toEqual(['Amazing Grace']);
    expect(snap.operator.outline).toHaveLength(1);
    expect(snap.operator.mode).toBe('logo');
  });

  it('saves a new song, adds it to the setlist and shows it', () => {
    const { model, changes } = makeModel();
    expect(model.dispatch({ type: 'song/save', id: null, title: 'Be Thou My Vision', source: BE_THOU_MY_VISION_CHORDPRO })).toBeNull();
    const song = model.snapshot().songs.find((s) => s.title === 'Be Thou My Vision');
    expect(song?.sectionCount).toBe(4);
    if (!song) throw new Error('missing song');
    model.dispatch({ type: 'setlist/add', songId: song.id });
    model.dispatch({ type: 'jump', itemIndex: 1, sectionIndex: 1 });
    expect(model.projectorView()).toMatchObject({ kind: 'lyrics', sectionLabel: 'Chorus' });
    expect(changes()).toBeGreaterThan(0);
  });

  it('keeps cue notes and the service title across a restart', () => {
    const store = new MemoryPersistence();
    const first = makeModel(store).model;
    const itemId = first.operatorView().outline[0]?.itemId ?? '';
    first.dispatch({ type: 'setlist/cue', itemId, cue: 'Hold on the chorus' });
    first.dispatch({ type: 'service/title', title: '  Evening service ' });
    expect(first.operatorView().outline[0]?.cue).toBe('Hold on the chorus');

    const second = makeModel(store).model;
    expect(second.operatorView().outline[0]?.cue).toBe('Hold on the chorus');
    expect(second.snapshot().serviceTitle).toBe('Evening service');
    second.dispatch({ type: 'service/title', title: '   ' });
    expect(second.snapshot().serviceTitle).toBe('Sunday Service');
  });

  it('handles clear and live commands', () => {
    const { model } = makeModel();
    model.dispatch({ type: 'jump', itemIndex: 0, sectionIndex: 1 });
    model.dispatch({ type: 'clear' });
    expect(model.projectorView()).toEqual({ kind: 'clear' });
    model.dispatch({ type: 'live' });
    expect(model.projectorView()).toMatchObject({ kind: 'lyrics', sectionLabel: 'Verse 2' });
  });

  it('refuses a song with no lyrics', () => {
    const { model } = makeModel();
    const problem = model.dispatch({ type: 'song/save', id: null, title: 'Empty', source: '   \n\n' });
    expect(problem).toMatch(/no lyrics/);
    expect(model.snapshot().songs).toHaveLength(1);
  });

  it('edits an existing song in place', () => {
    const { model } = makeModel();
    const id = model.snapshot().songs[0]?.id ?? '';
    model.dispatch({ type: 'song/save', id, title: 'Amazing Grace (edited)', source: AMAZING_GRACE_PLAIN });
    expect(model.snapshot().songs).toHaveLength(1);
    expect(model.getEditable(id)?.title).toBe('Amazing Grace (edited)');
  });

  it('removes a deleted song from the setlist and keeps the cursor valid', () => {
    const { model } = makeModel();
    const id = model.snapshot().songs[0]?.id ?? '';
    model.dispatch({ type: 'next' });
    model.dispatch({ type: 'song/delete', id });
    const view = model.operatorView();
    expect(view.outline).toEqual([]);
    expect(view.current).toBeNull();
    expect(() => model.dispatch({ type: 'next' })).not.toThrow();
  });

  it('imports a file, using the file name when the text has no title', () => {
    const { model } = makeModel();
    expect(model.importSource(AMAZING_GRACE_PLAIN, 'my-file')).toBeNull();
    expect(model.snapshot().songs.map((s) => s.title)).toContain('my-file');
    expect(model.importSource(BE_THOU_MY_VISION_CHORDPRO, 'ignored')).toBeNull();
    expect(model.snapshot().songs.map((s) => s.title)).toContain('Be Thou My Vision');
  });

  it('survives a restart: library, setlist and position come back, but the screen starts on the logo', () => {
    const store = new MemoryPersistence();
    const first = makeModel(store).model;
    first.dispatch({ type: 'jump', itemIndex: 0, sectionIndex: 2 });
    first.flush();

    const second = makeModel(store).model;
    expect(second.snapshot().songs).toHaveLength(1);
    const view = second.operatorView();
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

describe('persistence', () => {
  it('drops malformed entries instead of crashing', () => {
    const data = parseStoredData(
      {
        songs: [{ id: 'a', title: 'A', source: 'x' }, { id: 5 }, null],
        setlist: [{ id: 'i', songId: 'a' }, { id: 'j', songId: 'missing' }],
        cursor: { itemIndex: 'no' },
        settings: { remoteToken: 'short', remotePort: 80 }
      },
      () => 'generated-token'
    );
    expect(data?.songs).toHaveLength(1);
    expect(data?.setlist).toHaveLength(1);
    expect(data?.cursor).toEqual({ itemIndex: 0, sectionIndex: 0, slideIndex: 0 });
    expect(data?.settings.remoteToken).toBe('generated-token');
    expect(data?.settings.remotePort).toBe(8080);
    expect(parseStoredData('nonsense', () => 't')).toBeNull();
  });

  it('writes a file, keeps a backup, and recovers from a corrupt main file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'xp-'));
    try {
      const path = join(dir, 'nested', 'library.json');
      const store = new FilePersistence(path, () => 'generated-token');
      expect(store.load()).toBeNull();
      const { model } = makeModel(store);
      model.dispatch({ type: 'song/save', id: null, title: 'Second', source: AMAZING_GRACE_PLAIN });
      model.flush();
      model.flush(); // second write creates the .bak copy of the first
      expect(store.load()?.songs).toHaveLength(2);

      writeFileSync(path, '{ this is not json', 'utf8');
      expect(store.load()?.songs.length).toBeGreaterThan(0);
      expect(readFileSync(`${path}.bak`, 'utf8')).toContain('Second');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
