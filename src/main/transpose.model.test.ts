import { describe, expect, it } from 'vitest';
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

// An invented song with chords.
const SONG = '{key: G}\nVerse 1\n[G]Morning light on the [D/F#]hill\n[Em]Birds are waking [C]still';

describe('AppModel: transposing a song', () => {
  it('moves the chords and key in the library, shows them on the stage display, and can be undone', () => {
    const model = makeModel();
    model.dispatch({ type: 'song/save', id: null, title: 'Morning Light', source: SONG, background: null });
    const song = model.snapshot().songs.find((s) => s.title === 'Morning Light');
    if (!song) throw new Error('missing song');
    model.dispatch({ type: 'setlist/add', songId: song.id });
    model.dispatch({ type: 'settings/chords', show: true });
    model.dispatch({ type: 'jump', itemIndex: 1, sectionIndex: 0 });
    expect(model.operatorView().song).toMatchObject({ songId: song.id, hasChords: true, key: 'G' });

    expect(model.dispatch({ type: 'song/transpose', id: song.id, steps: 2 })).toBeNull();
    expect(model.getEditable(song.id)?.source).toContain('{key: A}');
    expect(model.getEditable(song.id)?.source).toContain('[A]Morning light on the [E/G#]hill');
    expect(model.operatorView().song?.key).toBe('A');
    expect(model.stageView().chords?.[0]?.map((c) => c.name)).toEqual(['A', 'E/G#']);
    // The congregation's slide is unchanged.
    expect(model.projectorView()).toMatchObject({ lines: ['Morning light on the hill', 'Birds are waking still'] });

    model.dispatch({ type: 'history/undo' });
    expect(model.getEditable(song.id)?.source).toBe(SONG);
  });

  it('refuses a song with no chords, and an unknown song', () => {
    const model = makeModel();
    const sample = model.snapshot().songs[0];
    expect(model.dispatch({ type: 'song/transpose', id: sample?.id ?? '', steps: 1 })).toMatch(/no chords/);
    expect(model.dispatch({ type: 'song/transpose', id: 'nope', steps: 1 })).toMatch(/could not be found/);
    expect(model.operatorView().song?.hasChords ?? false).toBe(false);
  });
});
