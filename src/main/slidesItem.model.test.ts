import { describe, expect, it } from 'vitest';
import { cleanImportedSlides } from '../core/decks';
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

const PIC_A = 'aaaaaaaa-0000-0000-0000-000000000001.png';
const PIC_B = 'aaaaaaaa-0000-0000-0000-000000000002.jpg';

// Invented slides.
const SLIDES = [
  { lines: ['Welcome to the harvest supper'], image: null, fill: false },
  { lines: [], image: PIC_A, fill: true },
  { lines: ['Our new building', 'Opening in the spring'], image: PIC_B, fill: false }
];

function addSlides(model: AppModel, title = 'Supper slides'): number {
  expect(model.dispatch({ type: 'item/add', draft: { kind: 'slides', title, slides: SLIDES }, background: null })).toBeNull();
  return model.operatorView().outline.length - 1;
}

describe('cleanImportedSlides', () => {
  it('keeps good slides and drops the rest', () => {
    expect(cleanImportedSlides(SLIDES)).toEqual(SLIDES);
    expect(cleanImportedSlides('nope')).toEqual([]);
    const messy = cleanImportedSlides([
      { lines: ['  Hello  ', '', 5, 'x'.repeat(500)], image: '../evil.png', fill: true },
      { lines: [], image: null, fill: true },
      { lines: Array.from({ length: 30 }, (_, i) => `l${i}`), image: PIC_A, fill: 'yes' },
      null,
      7
    ]);
    expect(messy).toHaveLength(2);
    expect(messy[0]?.lines).toEqual(['Hello', 'x'.repeat(300)]);
    expect(messy[0]).toMatchObject({ image: null, fill: false });
    expect(messy[1]?.lines).toHaveLength(12);
    expect(messy[1]).toMatchObject({ image: PIC_A, fill: false });
    expect(cleanImportedSlides(Array.from({ length: 500 }, () => SLIDES[0]))).toHaveLength(200);
  });
});

describe('AppModel: imported slides', () => {
  it('adds an item whose slides the operator walks through with Next', () => {
    const model = makeModel();
    const index = addSlides(model);
    expect(model.operatorView().outline[index]).toMatchObject({ title: 'Supper slides', itemKind: 'slides' });
    model.dispatch({ type: 'jump', itemIndex: index, sectionIndex: 0 });
    expect(model.projectorView()).toMatchObject({ kind: 'lyrics', lines: ['Welcome to the harvest supper'] });
    model.dispatch({ type: 'next' });
    expect(model.projectorView()).toMatchObject({ kind: 'lyrics', lines: [], image: PIC_A, fill: true });
    model.dispatch({ type: 'next' });
    expect(model.projectorView()).toMatchObject({ lines: ['Our new building', 'Opening in the spring'], image: PIC_B });
    expect(model.projectorView()).not.toHaveProperty('fill');
    expect(model.operatorView().song?.slides).toHaveLength(3);
    expect(model.operatorView().song?.slides[1]).toMatchObject({ fill: true, image: PIC_A });
  });

  it('is kept when the app is closed and opened again', () => {
    const store = new MemoryPersistence();
    const model = makeModel(store);
    addSlides(model);
    model.flush();
    const again = makeModel(store);
    const item = again.operatorView().outline.find((o) => o.itemKind === 'slides');
    expect(item?.title).toBe('Supper slides');
    again.dispatch({ type: 'jump', itemIndex: again.operatorView().outline.findIndex((o) => o.itemKind === 'slides'), sectionIndex: 0, slideIndex: 1 });
    expect(again.projectorView()).toMatchObject({ fill: true, image: PIC_A });
  });

  it('can be renamed, and its slides are not edited in place', () => {
    const model = makeModel();
    const index = addSlides(model);
    const itemId = model.operatorView().outline[index]?.itemId ?? '';
    model.dispatch({ type: 'item/update', itemId, draft: { kind: 'slides', title: 'Renamed', slides: SLIDES }, background: null });
    expect(model.operatorView().outline[index]?.title).toBe('Renamed');
    model.dispatch({ type: 'jump', itemIndex: index, sectionIndex: 0 });
    expect(model.operatorView().song?.slides[0]?.raw).toBeNull();
    expect(model.dispatch({ type: 'song/editSlide', itemId, sectionIndex: 0, slideIndex: 0, text: 'x' })).toMatch(/Only the words of a song/);
  });

  it('can be duplicated and removed like any item, and an empty import is refused by the save file reader', () => {
    const model = makeModel();
    const index = addSlides(model);
    const itemId = model.operatorView().outline[index]?.itemId ?? '';
    const count = model.operatorView().outline.length;
    model.dispatch({ type: 'setlist/duplicate', itemId });
    expect(model.operatorView().outline).toHaveLength(count + 1);
    model.dispatch({ type: 'setlist/remove', itemId });
    expect(model.operatorView().outline).toHaveLength(count);
    const deps = { newToken: () => 'generated-token', newId: () => 'migrated-id', today: () => '2026-12-06' };
    const loaded = parseStoredData(
      { songs: [], services: [{ id: 's1', title: 'T', date: '2026-12-06', items: [{ id: 'i1', kind: 'slides', title: 'Empty', slides: [] }, { id: 'i2', kind: 'slides', title: 'Fine', slides: SLIDES }] }], settings: {} },
      deps
    );
    expect(loaded?.services[0]?.items.map((i) => i.id)).toEqual(['i2']);
  });
});
