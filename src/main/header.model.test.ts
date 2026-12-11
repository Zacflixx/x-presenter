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
  return new AppModel(new MemoryPersistence(), { newId: () => `id${++n}`, newToken: () => 'token-token-token', now: () => new Date(2026, 11, 11, 10, 0, 0) }, () => undefined);
}

describe('AppModel: playlist headers', () => {
  it('steps over a header, so Next goes from one song to the next and Previous comes back the same way', () => {
    const model = makeModel();
    model.dispatch({ type: 'song/save', id: null, title: 'First Song', source: 'Verse 1\nOne line here', background: null });
    model.dispatch({ type: 'song/save', id: null, title: 'Second Song', source: 'Verse 1\nTwo line here', background: null });
    const first = model.snapshot().songs.find((x) => x.title === 'First Song');
    const second = model.snapshot().songs.find((x) => x.title === 'Second Song');
    if (!first || !second) throw new Error('missing songs');
    model.dispatch({ type: 'setlist/clear' });
    model.dispatch({ type: 'setlist/add', songId: first.id });
    model.dispatch({ type: 'item/add', draft: { kind: 'header', title: 'Sermon' }, background: null });
    model.dispatch({ type: 'setlist/add', songId: second.id });

    model.dispatch({ type: 'jump', itemIndex: 0, sectionIndex: 0 });
    expect(model.operatorView().song?.title).toBe('First Song');
    model.dispatch({ type: 'next' });
    expect(model.operatorView().song?.title).toBe('Second Song');
    model.dispatch({ type: 'prev' });
    expect(model.operatorView().song?.title).toBe('First Song');
  });

  it('shows the header in the playlist with its title', () => {
    const model = makeModel();
    model.dispatch({ type: 'setlist/clear' });
    model.dispatch({ type: 'item/add', draft: { kind: 'header', title: 'Offertory' }, background: null });
    const outline = model.operatorView().outline;
    expect(outline.map((o) => o.title)).toContain('Offertory');
  });
});
