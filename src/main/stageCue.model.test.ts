import { describe, expect, it } from 'vitest';
import { cleanCue, cueNeedsRedraw, cueView, parseCues, startCue } from '../core/cues';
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

function setup(store: Persistence = new MemoryPersistence()): { model: AppModel; clock: { ms: number } } {
  const clock = { ms: new Date(2026, 11, 6, 10, 0, 0).getTime() };
  let n = 0;
  const model = new AppModel(store, { newId: () => `id${++n}`, newToken: () => 'token-token-token', now: () => new Date(clock.ms) }, () => undefined);
  return { model, clock };
}

describe('cleanCue and parseCues', () => {
  it('needs words or a countdown, and tidies the rest', () => {
    expect(cleanCue({ text: '  Repeat\nthe chorus ', mode: 'full', minutes: 3.6 }, 'a')).toEqual({ id: 'a', text: 'Repeat the chorus', mode: 'full', minutes: 4 });
    expect(cleanCue({ text: '', minutes: 5 }, 'a')).toMatchObject({ text: '', minutes: 5, mode: 'bottom' });
    expect(cleanCue({ text: '   ' }, 'a')).toBeNull();
    expect(cleanCue({ text: 'x', mode: 'weird', minutes: -4 }, 'a')).toEqual({ id: 'a', text: 'x', mode: 'bottom', minutes: null });
    expect(cleanCue({ text: 'x', minutes: 99999 }, 'a')?.minutes).toBe(600);
    expect(cleanCue('nope', 'a')).toBeNull();
  });
  it('reads a saved list defensively', () => {
    expect(parseCues('nope')).toBeNull();
    const list = parseCues([{ id: 'a', text: 'One' }, { id: 'a', text: 'Dup' }, { id: '', text: 'No id' }, { text: 'No id either' }, null, { id: 'b', text: '' }]);
    expect(list?.map((c) => c.id)).toEqual(['a']);
    expect(parseCues(Array.from({ length: 80 }, (_, i) => ({ id: `c${i}`, text: 't' })))).toHaveLength(30);
  });
});

describe('cue clock', () => {
  it('counts down, never below zero, and stops needing redraws a moment after it ends', () => {
    const active = startCue({ id: 'a', text: 'Break', mode: 'full', minutes: 2 }, 1000);
    expect(cueView(active, 1000)?.remainingMs).toBe(120000);
    expect(cueView(active, 61000)?.remainingMs).toBe(60000);
    expect(cueView(active, 999999)?.remainingMs).toBe(0);
    expect(cueNeedsRedraw(active, 100000)).toBe(true);
    expect(cueNeedsRedraw(active, 121000)).toBe(true);
    expect(cueNeedsRedraw(active, 125000)).toBe(false);
    expect(cueNeedsRedraw(startCue({ id: null, text: 'Note', mode: 'bottom', minutes: null }, 0), 9e9)).toBe(false);
    expect(cueView(null, 0)).toBeNull();
  });
});

describe('AppModel: stage cues', () => {
  it('starts with a few saved cues, and none showing', () => {
    const { model } = setup();
    expect(model.appSettings().stageCues.length).toBeGreaterThan(0);
    expect(model.snapshot().stageCue).toBeNull();
    expect(model.stageView().cue).toBeNull();
  });

  it('shows a typed cue on the stage display only, never on the projector', () => {
    const { model } = setup();
    model.dispatch({ type: 'jump', itemIndex: 0, sectionIndex: 0 });
    const projectorBefore = JSON.stringify(model.projectorView());
    expect(model.dispatch({ type: 'stagecue/now', text: 'Repeat the chorus', mode: 'bottom', minutes: null })).toBeNull();
    expect(model.stageView().cue).toEqual({ text: 'Repeat the chorus', mode: 'bottom', remainingMs: null });
    expect(model.snapshot().stageCue).toMatchObject({ id: null, text: 'Repeat the chorus' });
    expect(JSON.stringify(model.projectorView())).toBe(projectorBefore);
    expect(JSON.stringify(model.operatorView())).not.toContain('Repeat the chorus');
    model.dispatch({ type: 'stagecue/show', id: null });
    expect(model.stageView().cue).toBeNull();
  });

  it('runs a stage-only countdown that keeps the screens redrawing, and it never touches a public countdown', () => {
    const { model, clock } = setup();
    model.dispatch({ type: 'stagecue/now', text: 'Break', mode: 'full', minutes: 5 });
    expect(model.stageView().cue).toEqual({ text: 'Break', mode: 'full', remainingMs: 300000 });
    clock.ms += 90000;
    expect(model.stageView().cue?.remainingMs).toBe(210000);
    expect(model.tick()).toBe(true);
    expect(model.snapshot().stageCue?.remainingMs).toBe(210000);
    clock.ms += 10 * 60000;
    expect(model.stageView().cue?.remainingMs).toBe(0);
    clock.ms += 5000;
    expect(model.tick()).toBe(false);
    expect(model.operatorView().screen.kind).not.toBe('share');
  });

  it('saves, edits and deletes cues, shows a saved one, and refuses empty ones', () => {
    const { model } = setup();
    const before = model.appSettings().stageCues.length;
    expect(model.dispatch({ type: 'stagecue/save', cue: { id: '', text: 'Slow down', mode: 'bottom', minutes: null } })).toBeNull();
    const saved = model.appSettings().stageCues.at(-1);
    expect(saved).toMatchObject({ text: 'Slow down', mode: 'bottom' });
    expect(model.appSettings().stageCues).toHaveLength(before + 1);
    model.dispatch({ type: 'stagecue/save', cue: { id: saved?.id ?? '', text: 'Slow down a lot', mode: 'full', minutes: 2 } });
    expect(model.appSettings().stageCues).toHaveLength(before + 1);
    expect(model.appSettings().stageCues.at(-1)).toMatchObject({ text: 'Slow down a lot', mode: 'full', minutes: 2 });

    model.dispatch({ type: 'stagecue/show', id: saved?.id ?? '' });
    expect(model.snapshot().stageCue).toMatchObject({ id: saved?.id, mode: 'full', remainingMs: 120000 });
    model.dispatch({ type: 'stagecue/delete', id: saved?.id ?? '' });
    expect(model.snapshot().stageCue).toBeNull();
    expect(model.appSettings().stageCues).toHaveLength(before);

    expect(model.dispatch({ type: 'stagecue/save', cue: { id: '', text: '  ', mode: 'bottom', minutes: null } })).toMatch(/needs some words/);
    expect(model.dispatch({ type: 'stagecue/now', text: '', mode: 'bottom', minutes: null })).toMatch(/needs some words/);
    model.dispatch({ type: 'stagecue/show', id: 'nope' });
    expect(model.snapshot().stageCue).toBeNull();
  });

  it('stops at thirty saved cues', () => {
    const { model } = setup();
    for (let i = 0; i < 40; i++) model.dispatch({ type: 'stagecue/save', cue: { id: '', text: `Cue ${i}`, mode: 'bottom', minutes: null } });
    expect(model.appSettings().stageCues).toHaveLength(30);
    expect(model.dispatch({ type: 'stagecue/save', cue: { id: '', text: 'One too many', mode: 'bottom', minutes: null } })).toMatch(/too many/);
  });

  it('keeps saved cues between runs, but a showing cue never comes back by itself', () => {
    const store = new MemoryPersistence();
    const { model } = setup(store);
    model.dispatch({ type: 'stagecue/save', cue: { id: '', text: 'Keep me', mode: 'full', minutes: 7 } });
    model.dispatch({ type: 'stagecue/now', text: 'Showing', mode: 'bottom', minutes: null });
    model.flush();
    const again = setup(store).model;
    expect(again.appSettings().stageCues.some((c) => c.text === 'Keep me' && c.minutes === 7)).toBe(true);
    expect(again.snapshot().stageCue).toBeNull();
  });

  it('an older saved library with no cues gets the starter cues', () => {
    const deps = { newToken: () => 'generated-token', newId: () => 'migrated-id', today: () => '2026-12-06' };
    expect(parseStoredData({ songs: [], services: [], settings: {} }, deps)?.settings.stageCues.length).toBeGreaterThan(0);
    expect(parseStoredData({ songs: [], services: [], settings: { stageCues: [] } }, deps)?.settings.stageCues).toEqual([]);
  });
});
