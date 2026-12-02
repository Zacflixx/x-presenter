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

function makeModel(store: Persistence = new MemoryPersistence()): AppModel {
  let n = 0;
  return new AppModel(store, { newId: () => `id${++n}`, newToken: () => 'token-token-token', now: () => new Date(2026, 11, 6, 10, 0, 0) }, () => undefined);
}

const SONG = 'Verse 1\nMorning light on the hill\nBirds are waking still\n\nChorus\nSing it out\nSing it out';

function setup(store?: Persistence): { model: AppModel; itemId: string; songId: string } {
  const model = makeModel(store);
  model.dispatch({ type: 'song/save', id: null, title: 'Morning Light', source: SONG, background: null });
  const saved = model.snapshot().songs.find((s) => s.title === 'Morning Light');
  if (!saved) throw new Error('missing song');
  model.dispatch({ type: 'setlist/add', songId: saved.id });
  model.dispatch({ type: 'jump', itemIndex: 1, sectionIndex: 0 });
  const itemId = model.operatorView().outline.find((o) => o.songId === saved.id)?.itemId ?? '';
  return { model, itemId, songId: saved.id };
}

describe('AppModel: editing a slide in place', () => {
  it('offers the words as written, and saves the change into the song in the library', () => {
    const { model, itemId, songId } = setup();
    const slides = model.operatorView().song?.slides ?? [];
    expect(slides[0]?.raw).toBe('Morning light on the hill\nBirds are waking still');
    expect(model.dispatch({ type: 'song/editSlide', itemId, sectionIndex: 0, slideIndex: 0, text: 'Morning light on the hills\nBirds are waking up' })).toBeNull();
    expect(model.operatorView().song?.slides[0]?.lines).toEqual(['Morning light on the hills', 'Birds are waking up']);
    expect(model.getEditable(songId)?.source).toContain('Birds are waking up');
    expect(model.getEditable(songId)?.source).toContain('Chorus\nSing it out');
    // The screen shows it straight away.
    expect(model.projectorView()).toMatchObject({ lines: ['Morning light on the hills', 'Birds are waking up'] });
  });

  it('is kept when the app is closed and opened again, and can be undone', () => {
    const store = new MemoryPersistence();
    const { model, itemId, songId } = setup(store);
    model.dispatch({ type: 'song/editSlide', itemId, sectionIndex: 1, slideIndex: 0, text: 'Sing it loud' });
    model.flush();
    expect(makeModel(store).getEditable(songId)?.source).toContain('Sing it loud');
    model.dispatch({ type: 'history/undo' });
    expect(model.getEditable(songId)?.source).toBe(SONG);
  });

  it('changes the song for every service that uses it', () => {
    const { model, itemId, songId } = setup();
    model.dispatch({ type: 'service/duplicate', id: model.snapshot().currentServiceId });
    model.dispatch({ type: 'song/editSlide', itemId, sectionIndex: 1, slideIndex: 0, text: 'Changed chorus' });
    const other = model.snapshot().services.find((s) => s.id !== model.snapshot().currentServiceId);
    model.dispatch({ type: 'service/open', id: other?.id ?? '' });
    expect(model.getEditable(songId)?.source).toContain('Changed chorus');
  });

  it('does nothing when the words are unchanged, and refuses empty or silly input', () => {
    const { model, itemId, songId } = setup();
    expect(model.dispatch({ type: 'song/editSlide', itemId, sectionIndex: 0, slideIndex: 0, text: 'Morning light on the hill\nBirds are waking still' })).toBeNull();
    expect(model.getEditable(songId)?.source).toBe(SONG);
    expect(model.dispatch({ type: 'song/editSlide', itemId, sectionIndex: 0, slideIndex: 0, text: '  \n ' })).toMatch(/cannot be empty/);
    expect(model.dispatch({ type: 'song/editSlide', itemId, sectionIndex: 9, slideIndex: 0, text: 'x' })).toMatch(/cannot be edited/);
    expect(model.dispatch({ type: 'song/editSlide', itemId: 'nope', sectionIndex: 0, slideIndex: 0, text: 'x' })).toMatch(/Only the words of a song/);
    expect(model.dispatch({ type: 'song/editSlide', itemId, sectionIndex: 0, slideIndex: 0, text: 'x'.repeat(3000) })).toMatch(/too long/);
    expect(model.getEditable(songId)?.source).toBe(SONG);
  });

  it('only songs are edited this way: a notice has no words to edit in place', () => {
    const model = makeModel();
    model.dispatch({ type: 'item/add', draft: { kind: 'notice', title: 'Notice', body: 'Tea after the service' }, background: null });
    const notice = model.operatorView().outline.find((o) => o.itemKind === 'notice');
    model.dispatch({ type: 'jump', itemIndex: model.operatorView().outline.findIndex((o) => o.itemKind === 'notice'), sectionIndex: 0 });
    expect(model.operatorView().song?.slides[0]?.raw).toBeNull();
    expect(model.dispatch({ type: 'song/editSlide', itemId: notice?.itemId ?? '', sectionIndex: 0, slideIndex: 0, text: 'x' })).toMatch(/Only the words of a song/);
  });
});
