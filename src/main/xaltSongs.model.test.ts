import { describe, expect, it } from 'vitest';
import type { XaltSong } from '../core/xalt';
import { AppModel } from './model';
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

function makeModel(): AppModel {
  let n = 0;
  return new AppModel(new MemoryPersistence(), { newId: () => `id${++n}`, newToken: () => 'token-token-token', now: () => new Date(2026, 11, 6, 10, 0, 0) }, () => undefined);
}

// Invented songs.
const light: XaltSong = { title: 'Morning Light', writer: 'A. Writer', key: 'G', ccli: '1234567', chart: 'Verse 1\nMorning light\nQuiet hill\n\nChorus\nSing it out' };
const hill: XaltSong = { title: 'Quiet Hill', writer: null, key: null, ccli: null, chart: 'Verse 1\nQuiet hill\nStill water' };

describe('AppModel: songs from the Xalt library', () => {
  it('adds songs to the library with their writer and CCLI number, without touching the service', () => {
    const model = makeModel();
    const before = model.operatorView().outline.length;
    expect(model.dispatch({ type: 'xalt/songs', songs: [light, hill], toService: false })).toBeNull();
    const titles = model.snapshot().songs.map((s) => s.title);
    expect(titles).toEqual(expect.arrayContaining(['Morning Light', 'Quiet Hill']));
    expect(model.operatorView().outline).toHaveLength(before);
    const report = model.snapshot().songs.find((s) => s.title === 'Morning Light');
    expect(report?.author).toBe('A. Writer');
    expect(model.getEditable(report?.id ?? '')?.source).toContain('{ccli: 1234567}');
  });

  it('adds them to the open service when asked, and undo takes them out again', () => {
    const model = makeModel();
    const before = model.operatorView().outline.length;
    model.dispatch({ type: 'xalt/songs', songs: [light, hill], toService: true });
    expect(model.operatorView().outline.map((o) => o.title).slice(before)).toEqual(['Morning Light', 'Quiet Hill']);
    model.dispatch({ type: 'history/undo' });
    expect(model.operatorView().outline).toHaveLength(before);
  });

  it('never overwrites a song that is already there, but still puts it in the service', () => {
    const model = makeModel();
    model.dispatch({ type: 'song/save', id: null, title: 'morning  light', source: 'Verse 1\nMy own words\nStay as they are', background: null });
    const mine = model.snapshot().songs.find((s) => s.title === 'morning  light');
    model.dispatch({ type: 'xalt/songs', songs: [light], toService: true });
    expect(model.snapshot().songs.filter((s) => s.title.toLowerCase().includes('morning'))).toHaveLength(1);
    expect(model.getEditable(mine?.id ?? '')?.source).toContain('My own words');
    expect(model.operatorView().outline.at(-1)?.title).toBe('morning  light');
  });

  it('ignores songs it cannot use, and refuses silly amounts', () => {
    const model = makeModel();
    const count = model.snapshot().songs.length;
    expect(model.dispatch({ type: 'xalt/songs', songs: [{ ...light, chart: '   ' }, { nonsense: true } as unknown as XaltSong], toService: false })).toMatch(/None of those songs/);
    expect(model.snapshot().songs).toHaveLength(count);
    expect(model.dispatch({ type: 'xalt/songs', songs: Array.from({ length: 201 }, () => light), toService: false })).toMatch(/too many/);
  });
});
