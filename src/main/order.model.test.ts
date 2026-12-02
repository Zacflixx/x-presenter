import { describe, expect, it } from 'vitest';
import { arranged } from '../core/decks';
import { parseSong } from '../core/parser';
import type { Song } from '../core/types';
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

function makeModel(store: Persistence = new MemoryPersistence()): AppModel {
  let n = 0;
  return new AppModel(store, { newId: () => `id${++n}`, newToken: () => 'token-token-token', now: () => new Date(2026, 11, 6, 10, 0, 0) }, () => undefined);
}

// Invented song: four verses of four lines, then a chorus.
const LYRICS = [
  '[Verse 1]',
  'Morning light on the hill',
  'Birds are waking still',
  'Water running to the sea',
  'Calling out to me',
  '',
  '[Chorus]',
  'Sing it out',
  'Sing it again',
  'Sing it all the way home',
  'Hold on to the song'
].join('\n');

function setup(): { model: AppModel; itemId: string; songId: string; store: MemoryPersistence } {
  const store = new MemoryPersistence();
  const model = makeModel(store);
  model.dispatch({ type: 'song/save', id: null, title: 'Morning Light', source: LYRICS, background: null });
  const saved = model.snapshot().songs.find((s) => s.title === 'Morning Light');
  if (!saved) throw new Error('missing song');
  model.dispatch({ type: 'setlist/add', songId: saved.id });
  model.dispatch({ type: 'song/reflow', id: saved.id, maxLines: 2 });
  model.dispatch({ type: 'jump', itemIndex: 1, sectionIndex: 0 });
  return { model, itemId: model.operatorView().outline.find((o) => o.songId === saved.id)?.itemId ?? '', songId: saved.id, store };
}

const shorts = (model: AppModel): string[] => model.operatorView().song?.slides.map((s) => s.lines.join(' / ')) ?? [];

describe('a custom slide order and a song that changes', () => {
  it('is dropped when Reflow changes the number of slides, so the lyrics stay whole and in order', () => {
    const { model, itemId, songId } = setup();
    expect(shorts(model)).toHaveLength(4); // 2 + 2 slides at two lines each
    model.dispatch({ type: 'item/slideMove', itemId, from: 0, to: 1 });
    expect(model.operatorView().song?.customOrder).toBe(true);

    const note = model.dispatch({ type: 'song/reflow', id: songId, maxLines: 1 });
    expect(note).toMatch(/custom slide order .* was reset/);
    expect(model.operatorView().song?.customOrder).toBe(false);
    expect(shorts(model)).toHaveLength(8);
    expect(shorts(model)[0]).toBe('Morning light on the hill');
    expect(shorts(model)[7]).toBe('Hold on to the song');
  });

  it('is dropped when the words are edited so there are more or fewer slides', () => {
    const { model, itemId, songId } = setup();
    model.dispatch({ type: 'item/slideDuplicate', itemId, index: 0 });
    expect(model.operatorView().song?.customOrder).toBe(true);
    const longer = `${LYRICS}\nOne more line\nAnd another\nAnd a third`;
    expect(model.dispatch({ type: 'song/save', id: songId, title: 'Morning Light', source: longer, background: null })).toMatch(/was reset/);
    expect(model.operatorView().song?.customOrder).toBe(false);
    expect(shorts(model).join(' | ')).toContain('And a third');
  });

  it('is kept when the change does not alter the number of slides (a word fixed)', () => {
    const { model, itemId } = setup();
    model.dispatch({ type: 'item/slideMove', itemId, from: 0, to: 1 });
    expect(model.dispatch({ type: 'song/editSlide', itemId, sectionIndex: 0, slideIndex: 1, text: 'Morning light on the hills\nBirds are waking up' })).toBeNull();
    expect(model.operatorView().song?.customOrder).toBe(true);
  });

  it('is used only when it was made for this many slides', () => {
    const parsed = parseSong('[Verse 1]\na\nb\nc\nd\ne\nf', { maxLinesPerSlide: 1 });
    const song: Song = { id: 's', title: 'T', author: null, key: null, source: '', sections: parsed.sections };
    expect(song.sections.flatMap((s) => s.slides)).toHaveLength(6);
    const count = (orderOf?: number): number => arranged(song, [0, 1, 2, 3], orderOf).sections.flatMap((x) => x.slides).length;
    expect(count(6)).toBe(4); // made for this song: slides left out stay out
    expect(count(4)).toBe(6); // made for a song of 4 slides: ignored, the song shows in its own order
    expect(count(undefined)).toBe(4); // an older save with no note is used as it was
  });

  it('keeps orderOf through a save and a reload, and an old save without it still loads', () => {
    const { model, itemId, store } = setup();
    model.dispatch({ type: 'item/slideMove', itemId, from: 0, to: 1 });
    model.flush();
    const saved = JSON.parse(JSON.stringify(store.data)) as StoredData;
    const item = saved.services[0]?.items.find((i) => i.id === itemId);
    expect(item).toMatchObject({ order: [1, 0, 2, 3], orderOf: 4 });
    const deps = { newToken: () => 'generated-token', newId: () => 'migrated-id', today: () => '2026-12-06' };
    const reloaded = parseStoredData(JSON.parse(JSON.stringify(saved)), deps);
    expect(reloaded?.services[0]?.items.find((i) => i.id === itemId)).toMatchObject({ orderOf: 4 });
    const legacy = JSON.parse(JSON.stringify(saved)) as { services: { items: Record<string, unknown>[] }[] };
    for (const it of legacy.services[0]?.items ?? []) delete it['orderOf'];
    const old = parseStoredData(legacy, deps);
    expect(old?.services[0]?.items.find((i) => i.id === itemId)).toMatchObject({ order: [1, 0, 2, 3] });
  });
});
