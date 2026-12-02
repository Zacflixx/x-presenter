import { describe, expect, it } from 'vitest';
import { AppModel } from './model';
import { parseStoredData } from './persistence';
import type { Persistence, StoredData } from './persistence';

class MemoryPersistence implements Persistence {
  data: StoredData | null = null;
  load(): StoredData | null {
    return this.data;
  }
  save(data: StoredData): void {
    this.data = data;
  }
}

const NOW = new Date(2026, 11, 6, 10, 0, 0);

function makeModel(persistence: Persistence = new MemoryPersistence()): AppModel {
  let n = 0;
  return new AppModel(persistence, { newId: () => `id${++n}${Math.random().toString(36).slice(2, 6)}`, newToken: () => 'token-token-token', now: () => NOW }, () => undefined);
}

// An invented song with its licence details.
const SONG = '{author: A. Writer}\n{ccli: 1234567}\n{copyright: 2020 Invented Music}\nVerse 1\nMorning light\nQuiet hill\n\nChorus\nSing it out';

function addSong(model: AppModel): string {
  model.dispatch({ type: 'song/save', id: null, title: 'Morning Light', source: SONG, background: null });
  const saved = model.snapshot().songs.find((s) => s.title === 'Morning Light');
  if (!saved) throw new Error('missing song');
  model.dispatch({ type: 'setlist/add', songId: saved.id });
  return saved.id;
}

describe('AppModel: licence details', () => {
  it('shows a credit only on the first slide, and only when switched on', () => {
    const model = makeModel();
    addSong(model);
    model.dispatch({ type: 'jump', itemIndex: 1, sectionIndex: 0 });
    expect(model.projectorView()).toMatchObject({ kind: 'lyrics', credit: null });
    model.dispatch({ type: 'settings/credit', show: true });
    expect(model.appSettings().showCredit).toBe(true);
    expect(model.projectorView()).toMatchObject({ credit: 'A. Writer · 2020 Invented Music · CCLI Song #1234567' });
    model.dispatch({ type: 'jump', itemIndex: 1, sectionIndex: 1 });
    expect(model.projectorView()).toMatchObject({ credit: null });
  });

  it('logs a song once a day, only while it is really live, and reports it', () => {
    const store = new MemoryPersistence();
    const model = makeModel(store);
    addSong(model);

    // The logo slide shows nothing of the song.
    expect(model.licenceReport('2026-12-01', '2026-12-31')).toEqual([]);
    model.dispatch({ type: 'blank' });
    model.dispatch({ type: 'jump', itemIndex: 1, sectionIndex: 0 });
    model.dispatch({ type: 'blank' });
    model.dispatch({ type: 'jump', itemIndex: 1, sectionIndex: 1 });
    model.dispatch({ type: 'next' });
    expect(model.licenceReport('2026-12-01', '2026-12-31')).toEqual([
      { title: 'Morning Light', writer: 'A. Writer', ccli: '1234567', copyright: '2020 Invented Music', days: 1, lastShown: '2026-12-06' }
    ]);

    // Bad dates give an empty report, and the log is saved and read back.
    expect(model.licenceReport('nope', '2026-12-31')).toEqual([]);
    expect(model.licenceReport(5, null)).toEqual([]);
    model.flush();
    expect(makeModel(store).licenceReport('2026-12-01', '2026-12-31')).toHaveLength(1);
  });

  it('keeps the log when the song is deleted', () => {
    const model = makeModel();
    const id = addSong(model);
    model.dispatch({ type: 'jump', itemIndex: 1, sectionIndex: 0 });
    model.dispatch({ type: 'song/delete', id });
    expect(model.licenceReport('2026-12-01', '2026-12-31').map((r) => r.title)).toEqual(['Morning Light']);
  });
});

describe('AppModel: church without CCLI', () => {
  it('is on by default, and switching it off hides the credit and stops noting songs', () => {
    const model = makeModel();
    expect(model.appSettings().licenceTools).toBe(true);
    addSong(model);
    model.dispatch({ type: 'settings/credit', show: true });
    model.dispatch({ type: 'settings/licence', on: false });
    expect(model.appSettings().licenceTools).toBe(false);
    model.dispatch({ type: 'jump', itemIndex: 1, sectionIndex: 0 });
    expect(model.projectorView()).toMatchObject({ kind: 'lyrics', credit: null });
    expect(model.licenceReport('2026-12-01', '2026-12-31')).toEqual([]);
  });

  it('keeps earlier notes, and starts again when switched back on', () => {
    const model = makeModel();
    addSong(model);
    model.dispatch({ type: 'jump', itemIndex: 1, sectionIndex: 0 });
    model.dispatch({ type: 'settings/licence', on: false });
    expect(model.licenceReport('2026-12-01', '2026-12-31')).toHaveLength(1);
    model.dispatch({ type: 'settings/licence', on: true });
    model.dispatch({ type: 'settings/credit', show: true });
    expect(model.projectorView()).toMatchObject({ credit: 'A. Writer \u00b7 2020 Invented Music \u00b7 CCLI Song #1234567' });
  });

  it('is remembered between runs, and an older library without the setting keeps the tools on', () => {
    const store = new MemoryPersistence();
    const model = makeModel(store);
    model.dispatch({ type: 'settings/licence', on: false });
    model.flush();
    expect(makeModel(store).appSettings().licenceTools).toBe(false);
  });

  it('an older saved library without the setting keeps the tools on', () => {
    const deps = { newToken: () => 'generated-token', newId: () => 'migrated-id', today: () => '2026-12-06' };
    const loaded = parseStoredData({ songs: [], services: [], settings: {} }, deps);
    expect(loaded?.settings.licenceTools).toBe(true);
    expect(parseStoredData({ songs: [], services: [], settings: { licenceTools: false } }, deps)?.settings.licenceTools).toBe(false);
  });
});
