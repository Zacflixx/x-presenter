import { describe, expect, it } from 'vitest';
import type { AppAction } from '../core/ipc';
import { AppModel } from './model';
import { parseStoredData } from './persistence';
import type { LoadDeps, Persistence, StoredData } from './persistence';

/** A small seeded random number generator, so a failure can be repeated exactly. */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class MemoryPersistence implements Persistence {
  data: StoredData | null = null;
  load(): StoredData | null {
    return this.data;
  }
  save(data: StoredData): void {
    // A real file is plain JSON, so go through JSON to be sure everything can be saved and read back.
    this.data = JSON.parse(JSON.stringify(data)) as StoredData;
  }
}

const loadDeps: LoadDeps = { newToken: () => 'generated-token', newId: () => 'migrated-id', today: () => '2026-12-06' };

const SOURCES = [
  'Verse 1\nOne line\nTwo line\n\nChorus\nSing it',
  '{title: Chords}\n{soc}\n[G]Hello [C]there\n{eoc}',
  '',
  '   \n\n',
  'Just one line',
  Array.from({ length: 30 }, (_, i) => `Line ${i}`).join('\n'),
  'éè unusual “quotes” — and symbols <b>&amp;</b>',
  '[Chorus]\n\n[Verse 2]\nAfter blank'
];

function pick<T>(rand: () => number, list: readonly T[]): T {
  return list[Math.floor(rand() * list.length)] as T;
}

function randomAction(rand: () => number, model: AppModel, now: { ms: number }): AppAction {
  const snap = model.snapshot();
  const ids = {
    song: snap.songs.map((s) => s.id),
    item: snap.operator.outline.map((o) => o.itemId),
    service: snap.services.map((s) => s.id),
    prop: snap.settings.props.map((p) => p.id)
  };
  const anyOr = (list: readonly string[]): string => (list.length > 0 && rand() < 0.85 ? pick(rand, list) : 'missing-id');
  const n = (max: number): number => Math.floor(rand() * max) - 1;
  const background = pick(rand, [
    null,
    { kind: 'color' as const, color: '#aabbcc' },
    { kind: 'color' as const, color: 'not a colour' },
    { kind: 'gradient' as const, from: '#000000', to: '#ffffff', angle: n(400) },
    { kind: 'image' as const, file: 'abc-1.png', maxLuminance: rand() },
    { kind: 'image' as const, file: '../x.png', maxLuminance: 2 },
    { kind: 'video' as const, file: 'v-1.webm', poster: null, maxLuminance: rand() }
  ]);
  now.ms += Math.floor(rand() * 90_000);
  const roll = Math.floor(rand() * 64);
  switch (roll) {
    case 0: case 1: case 2: case 3: return { type: 'next' };
    case 4: case 5: return { type: 'prev' };
    case 6: return { type: 'blank' };
    case 7: return { type: 'logo' };
    case 8: return { type: 'clear' };
    case 9: return { type: 'live' };
    case 10: case 11: return { type: 'jump', itemIndex: n(8), sectionIndex: n(6), slideIndex: n(4) };
    case 12: return { type: 'song/save', id: rand() < 0.5 ? null : anyOr(ids.song), title: pick(rand, ['', 'A song', 'x'.repeat(300)]), source: pick(rand, SOURCES), background: background };
    case 13: return { type: 'song/delete', id: anyOr(ids.song) };
    case 14: return { type: 'song/reflow', id: anyOr(ids.song), maxLines: rand() < 0.2 ? null : n(12) };
    case 15: case 16: return { type: 'setlist/add', songId: anyOr(ids.song) };
    case 17: return { type: 'setlist/remove', itemId: anyOr(ids.item) };
    case 18: return { type: 'setlist/move', itemId: anyOr(ids.item), delta: rand() < 0.5 ? -1 : 1 };
    case 19: return { type: 'setlist/reorder', itemId: anyOr(ids.item), toIndex: n(12) };
    case 20: return rand() < 0.1 ? { type: 'setlist/clear' } : { type: 'setlist/cue', itemId: anyOr(ids.item), cue: pick(rand, ['', 'Hold on', 'y'.repeat(500)]) };
    case 21: return { type: 'item/add', background, draft: pick(rand, [
      { kind: 'notice' as const, title: 'N', body: pick(rand, SOURCES) },
      { kind: 'reading' as const, reference: 'Ps 1', text: pick(rand, SOURCES) },
      { kind: 'welcome' as const },
      { kind: 'closing' as const, text: pick(rand, SOURCES) },
      { kind: 'countdown' as const, title: 'Soon', minutes: n(400) }
    ]) };
    case 22: return { type: 'item/update', itemId: anyOr(ids.item), background, draft: rand() < 0.5 ? null : { kind: 'notice', title: 'Edited', body: 'Body' } };
    case 23: case 24: return { type: 'item/slideMove', itemId: anyOr(ids.item), from: n(30), to: n(30) };
    case 25: return pick(rand, [
      { type: 'item/slideReset' as const, itemId: anyOr(ids.item) },
      { type: 'item/slideDuplicate' as const, itemId: anyOr(ids.item), index: n(30) },
      { type: 'item/slideRemove' as const, itemId: anyOr(ids.item), index: n(30) },
      { type: 'setlist/duplicate' as const, itemId: anyOr(ids.item) }
    ]);
    case 26: return { type: 'service/new', title: pick(rand, ['', 'Evening', 'z'.repeat(200)]), date: pick(rand, ['2026-12-20', 'bad', '2026-02-31']) };
    case 27: return { type: 'service/open', id: anyOr(ids.service) };
    case 28: return { type: 'service/rename', id: anyOr(ids.service), title: pick(rand, ['', 'Renamed']) };
    case 29: return { type: 'service/date', id: anyOr(ids.service), date: pick(rand, ['2027-01-01', 'nope']) };
    case 30: return { type: 'service/duplicate', id: anyOr(ids.service) };
    case 31: return rand() < 0.5 ? { type: 'service/delete', id: anyOr(ids.service) } : { type: 'service/title', title: 'Title' };
    case 32: return { type: 'timer/clock', op: pick(rand, ['start', 'pause', 'reset', 'planned'] as const), minutes: n(900) };
    case 33: case 34: return { type: 'timer/countdown', itemId: anyOr(ids.item), op: pick(rand, ['start', 'pause', 'reset'] as const) };
    case 35: return { type: 'message/show', id: rand() < 0.5 ? null : pick(rand, ['m-phones', 'missing']) };
    case 36: return { type: 'settings/messages', messages: [{ id: '', text: 'One' }, { id: 'm-phones', text: pick(rand, ['', 'Two']) }] };
    case 37: return { type: 'settings/welcome', welcome: { text: pick(rand, ['', 'Welcome\nTo all']), image: pick(rand, [null, 'abc-1.png', '../x.png', 'v-1.webm']) } };
    case 38: return { type: 'settings/background', background: background ?? { kind: 'color', color: '#112233' } };
    case 39: return { type: 'settings/chords', show: rand() < 0.5 };
    case 40: return { type: 'media/remove', file: 'abc-1.png' };
    case 41: case 42: return { type: 'history/undo' };
    case 43: return { type: 'history/redo' };
    case 44: case 45: return { type: 'share/start', sourceId: pick(rand, ['screen:1:0', 'window:9:0', '../bad', 'window:x:0']), name: pick(rand, ['', 'Chrome', 'w'.repeat(400)]), audio: rand() < 0.5 };
    case 46: case 47: return { type: 'share/toggle' };
    case 48: return { type: 'share/stop' };
    case 49: return { type: 'share/audio', audio: rand() < 0.5 };
    case 50: return { type: 'share/volume', volume: pick(rand, [-5, 0, 0.3, 1, 9, Number.NaN]) };
    case 51: return { type: 'share/ended', reason: pick(rand, ['', 'Closed', 'r'.repeat(500)]) };
    case 52: return { type: 'audio/play', file: pick(rand, ['t-1.mp3', 't-2.wav', 'nope.mp3', '../x.mp3']) };
    case 53: return { type: 'audio/toggle' };
    case 54: return { type: 'audio/stop' };
    case 55: return { type: 'audio/volume', volume: pick(rand, [-1, 0.4, 3, Number.NaN]) };
    case 56: return { type: 'audio/loop', loop: rand() < 0.5 };
    case 57: return { type: 'audio/ended', reason: pick(rand, [null, '', 'broke']) };
    case 58: return { type: 'audio/device', device: pick(rand, [null, { id: 'dev', label: 'Speakers' }, { id: '', label: 'x' }]) };
    case 59: case 60: return { type: 'prop/save', prop: { id: pick(rand, ['', 'p-speaker', 'missing']), kind: pick(rand, ['text', 'logo', 'bad'] as const) as 'text', name: pick(rand, ['', 'Guest']), title: pick(rand, ['', 'Anna']), subtitle: pick(rand, ['', 'Leader']), image: pick(rand, [null, 'logo-1.png', 't-1.mp3', '../x.png']), position: pick(rand, ['top-left', 'centre', 'nowhere'] as const) as 'centre', size: n(120) } };
    case 61: return { type: 'prop/show', id: rand() < 0.25 ? null : anyOr(ids.prop) };
    case 62: return rand() < 0.3 ? { type: 'prop/delete', id: anyOr(ids.prop) } : { type: 'prop/show', id: anyOr(ids.prop) };
    default: return { type: 'media/remove', file: pick(rand, ['t-1.mp3', 'abc-1.png', 'v-1.webm']) };
  }
}

/** Things that must always be true, whatever has happened. */
function checkInvariants(model: AppModel, step: string): void {
  const snap = model.snapshot();
  const op = snap.operator;
  expect(snap.services.length, step).toBeGreaterThan(0);
  expect(snap.services.some((s) => s.id === snap.currentServiceId), step).toBe(true);
  expect(['live', 'blank', 'logo', 'clear', 'share'], step).toContain(op.mode);
  expect(['lyrics', 'blank', 'logo', 'clear', 'share'], step).toContain(op.screen.kind);
  expect(['lyrics', 'blank', 'logo', 'clear', 'share'], step).toContain(model.projectorView().kind);
  // The picture on screen is a share only while something is being shared, and the projector is told the same.
  expect(op.screen.kind === 'share', step).toBe(snap.share !== null && op.mode === 'share');
  expect(model.shareStatus().showing, step).toBe(op.screen.kind === 'share');
  if (snap.share) {
    expect(snap.share.volume, step).toBeGreaterThanOrEqual(0);
    expect(snap.share.volume, step).toBeLessThanOrEqual(1);
    expect(snap.share.name.length, step).toBeGreaterThan(0);
  }
  // The slide on screen must exist.
  if (op.screen.kind === 'lyrics') expect(op.current, step).not.toBeNull();
  if (op.current) {
    expect(op.current.slideNumber, step).toBeGreaterThanOrEqual(1);
    expect(op.current.songSlideNumber, step).toBeLessThanOrEqual(op.current.songSlideCount);
    expect(op.current.style.contrast, step).toBeGreaterThanOrEqual(4.4);
  }
  // The grid agrees with the outline.
  if (op.song) {
    expect(op.song.slides.filter((s) => s.current).length, step).toBeLessThanOrEqual(1);
    expect(op.song.slides.length, step).toBeGreaterThan(0);
  }
  // Music and props always refer to things that exist.
  if (snap.audio) {
    expect(snap.audio.volume, step).toBeGreaterThanOrEqual(0);
    expect(snap.audio.volume, step).toBeLessThanOrEqual(1);
    expect(snap.settings.media.some((m) => m.kind === 'audio' && m.file === snap.audio?.file), step).toBe(true);
  }
  expect(snap.activePropId === null || snap.settings.props.some((p) => p.id === snap.activePropId), step).toBe(true);
  expect(snap.settings.props.length, step).toBeLessThanOrEqual(30);
  // Everything the windows receive must be plain data.
  expect(() => JSON.stringify(snap), step).not.toThrow();
  expect(() => JSON.stringify(model.stageView()), step).not.toThrow();
  expect(() => JSON.stringify(model.projectorView()), step).not.toThrow();
  model.tick();
}

describe('AppModel stress test', () => {
  for (const seed of [1, 7, 42, 2026, 98765]) {
    it(`survives thousands of random actions (seed ${seed}) and always saves a file that loads back the same`, () => {
      const rand = mulberry32(seed);
      const store = new MemoryPersistence();
      const now = { ms: Date.UTC(2026, 11, 6, 10, 0, 0) };
      let counter = 0;
      const make = (): AppModel =>
        new AppModel(
          store,
          { newId: () => `id-${seed}-${++counter}`, newToken: () => 'token-token-token', now: () => new Date(now.ms) },
          () => undefined
        );
      const model = make();
      model.addMedia({ kind: 'audio', file: 't-1.mp3', name: 'One', durationMs: 1000, maxLuminance: 0 });
      model.addMedia({ kind: 'audio', file: 't-2.wav', name: 'Two', durationMs: 2000, maxLuminance: 0 });

      const reached = { played: false, propShown: false, shared: false, items: 0, services: 0, songs: 0, undo: false, live: false, countdown: false, loops: 0 };
      for (let step = 0; step < 1500; step++) {
        const action = randomAction(rand, model, now);
        const label = `seed ${seed} step ${step}: ${JSON.stringify(action).slice(0, 160)}`;
        expect(() => model.dispatch(action), label).not.toThrow();
        checkInvariants(model, label);
        const s = model.snapshot();
        reached.items = Math.max(reached.items, s.operator.outline.length);
        reached.services = Math.max(reached.services, s.services.length);
        reached.songs = Math.max(reached.songs, s.songs.length);
        reached.undo ||= s.canUndo && s.canRedo;
        reached.live ||= s.operator.screen.kind === 'lyrics';
        reached.shared ||= s.operator.screen.kind === 'share';
        reached.played ||= s.audio?.playing === true;
        reached.propShown ||= s.activePropId !== null;
        reached.countdown ||= s.operator.outline.some((o) => o.itemKind === 'countdown');
        if (s.settings.defaultBackground.kind === 'video') reached.loops++;
      }

      // The random actions must really have built up a busy library, or this test proves nothing.
      expect(reached.items).toBeGreaterThanOrEqual(3);
      expect(reached.services).toBeGreaterThanOrEqual(2);
      expect(reached.songs).toBeGreaterThanOrEqual(2);
      expect(reached.undo).toBe(true);
      expect(reached.live).toBe(true);
      expect(reached.shared).toBe(true);
      expect(reached.played).toBe(true);
      expect(reached.propShown).toBe(true);
      expect(reached.countdown).toBe(true);

      // What is on disk loads back into an identical library, setlist and settings.
      model.flush();
      const saved = store.data;
      expect(saved).not.toBeNull();
      expect(parseStoredData(JSON.parse(JSON.stringify(saved)) as unknown, loadDeps)).not.toBeNull();
      const again = make();
      expect(again.snapshot().songs).toEqual(model.snapshot().songs);
      expect(again.snapshot().services).toEqual(model.snapshot().services);
      expect(again.snapshot().currentServiceId).toBe(model.snapshot().currentServiceId);
      expect(again.operatorView().outline.map((o) => [o.itemKind, o.title, o.slideCount])).toEqual(
        model.operatorView().outline.map((o) => [o.itemKind, o.title, o.slideCount])
      );
      expect(again.appSettings()).toEqual(model.appSettings());
    });
  }
});
