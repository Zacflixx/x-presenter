import { describe, expect, it } from 'vitest';
import { applyPresenterCommand, flattenFrames, initialPresenter, reconcile } from './presenter';
import type { PresenterCommand, PresenterState } from './presenter';
import { EMPTY_TIMERS } from './timers';
import { addSong, moveItem, removeItem, removeSong, setCue } from './setlist';
import { AMAZING_GRACE_PLAIN, BE_THOU_MY_VISION_CHORDPRO, lookupOf, makeSong } from './testSongs';
import type { SetlistItem } from './types';
import { buildOperatorView, buildProjectorView, buildStageView, lyricsToSlideView } from './view';

const grace = makeSong('grace', AMAZING_GRACE_PLAIN, 'Amazing Grace');
const vision = makeSong('vision', BE_THOU_MY_VISION_CHORDPRO);
const lookup = lookupOf(grace, vision);
const setlist: SetlistItem[] = [
  { id: 'a', kind: 'song', songId: 'grace' },
  { id: 'b', kind: 'song', songId: 'vision' }
];

function run(state: PresenterState, ...commands: PresenterCommand[]): PresenterState {
  return commands.reduce((s, c) => applyPresenterCommand(s, c, setlist, lookup), state);
}

describe('setlist operations', () => {
  it('adds, moves and removes', () => {
    let list = addSong([], 'grace', 'a');
    list = addSong(list, 'vision', 'b');
    expect(moveItem(list, 'b', -1).map((i) => i.id)).toEqual(['b', 'a']);
    expect(moveItem(list, 'a', -1).map((i) => i.id)).toEqual(['a', 'b']);
    expect(removeItem(list, 'a').map((i) => i.id)).toEqual(['b']);
    expect(removeSong(list, 'vision').map((i) => i.id)).toEqual(['a']);
  });
});

describe('presenter navigation', () => {
  it('starts on the logo and the first press reveals the first slide', () => {
    const start = initialPresenter();
    expect(buildProjectorView(start, setlist, lookup).kind).toBe('logo');
    const first = run(start, { type: 'next' });
    expect(first.mode).toBe('live');
    expect(first.cursor).toEqual({ itemIndex: 0, sectionIndex: 0, slideIndex: 0 });
  });

  it('moves through sections and across songs', () => {
    let s = run(initialPresenter(), { type: 'next' }, { type: 'next' });
    expect(s.cursor).toMatchObject({ itemIndex: 0, sectionIndex: 1 });
    s = run(s, { type: 'next' });
    expect(s.cursor).toMatchObject({ itemIndex: 1, sectionIndex: 0 });
  });

  it('stops at both ends instead of wrapping', () => {
    const frames = flattenFrames(setlist, lookup);
    let s = run(initialPresenter(), { type: 'next' });
    s = run(s, { type: 'prev' }, { type: 'prev' });
    expect(s.cursor).toEqual(frames[0]);
    for (let i = 0; i < frames.length + 5; i++) s = run(s, { type: 'next' });
    expect(s.cursor).toEqual(frames[frames.length - 1]);
  });

  it('toggles blank and logo, and advances out of blank', () => {
    let s = run(initialPresenter(), { type: 'next' });
    s = run(s, { type: 'blank' });
    expect(buildProjectorView(s, setlist, lookup).kind).toBe('blank');
    expect(run(s, { type: 'blank' }).cursor).toEqual(s.cursor);
    const advanced = run(s, { type: 'next' });
    expect(advanced.mode).toBe('live');
    expect(advanced.cursor).not.toEqual(s.cursor);
    expect(run(s, { type: 'logo' }).mode).toBe('logo');
  });

  it('jumps to a section and ignores bad jumps', () => {
    const s = run(initialPresenter(), { type: 'jump', itemIndex: 1, sectionIndex: 1 });
    expect(s.mode).toBe('live');
    expect(s.cursor).toEqual({ itemIndex: 1, sectionIndex: 1, slideIndex: 0 });
    expect(run(s, { type: 'jump', itemIndex: 9, sectionIndex: 0 })).toEqual(s);
    expect(run(s, { type: 'jump', itemIndex: 0, sectionIndex: 99 })).toEqual(s);
  });

  it('does nothing with an empty setlist', () => {
    const s = applyPresenterCommand(initialPresenter(), { type: 'next' }, [], lookup);
    expect(s).toEqual(initialPresenter());
  });

  it('reconciles the cursor after a song is removed', () => {
    const s = run(initialPresenter(), { type: 'jump', itemIndex: 1, sectionIndex: 2 });
    const shorter = removeItem(setlist, 'b');
    const fixed = reconcile(s, shorter, lookup);
    expect(fixed.cursor.itemIndex).toBe(0);
  });
});

describe('clear, live and slide jumps', () => {
  it('clear shows the background only and toggles back', () => {
    let s = run(initialPresenter(), { type: 'next' }, { type: 'clear' });
    expect(buildProjectorView(s, setlist, lookup)).toMatchObject({ kind: 'clear' });
    s = run(s, { type: 'clear' });
    expect(s.mode).toBe('live');
  });

  it('live brings back the selected slide from blank, logo or clear', () => {
    const live = run(initialPresenter(), { type: 'jump', itemIndex: 1, sectionIndex: 1 });
    for (const away of ['blank', 'logo', 'clear'] as const) {
      const hidden = run(live, { type: away });
      expect(hidden.mode).toBe(away);
      const back = run(hidden, { type: 'live' });
      expect(back).toEqual(live);
    }
  });

  it('jumps to a specific slide within a section', () => {
    const long = makeSong('long', Array.from({ length: 8 }, (_, i) => `Line ${i + 1}`).join('\n'), 'Long');
    const list: SetlistItem[] = [{ id: 'x', kind: 'song', songId: 'long' }];
    const look = lookupOf(long);
    const s = applyPresenterCommand(initialPresenter(), { type: 'jump', itemIndex: 0, sectionIndex: 0, slideIndex: 1 }, list, look);
    expect(s.cursor.slideIndex).toBe(1);
    expect(applyPresenterCommand(s, { type: 'jump', itemIndex: 0, sectionIndex: 0, slideIndex: 5 }, list, look)).toEqual(s);
  });
});

describe('song overview for the operator grid', () => {
  it('lists every slide with section colours, the current and next slide, and chips', () => {
    const s = run(initialPresenter(), { type: 'jump', itemIndex: 1, sectionIndex: 1 });
    const op = buildOperatorView(s, setlist, lookup);
    const song = op.song;
    if (!song) throw new Error('no song overview');
    expect(song.title).toBe('Be Thou My Vision');
    expect(song.key).toBe('D');
    expect(song.itemIndex).toBe(1);
    expect(song.itemCount).toBe(2);
    expect(song.slides.map((x) => x.short)).toEqual(['V1', 'C', 'V2', 'C']);
    expect(song.slides.map((x) => x.kind)).toEqual(['verse', 'chorus', 'verse', 'chorus']);
    expect(song.slides.filter((x) => x.current).map((x) => x.index)).toEqual([1]);
    expect(song.slides.filter((x) => x.next).map((x) => x.index)).toEqual([2]);
    expect(song.currentSlide).toBe(1);
    expect(song.sections.map((x) => x.firstSlide)).toEqual([0, 1, 2, 3]);
    expect(op.current?.songSlideNumber).toBe(2);
    expect(op.current?.songSlideCount).toBe(4);
    expect(op.upcoming.map((u) => u.sectionLabel)).toEqual(['Chorus']);
  });

  it('carries cue notes and clears them with empty text', () => {
    let list = setCue(setlist, 'a', '  Hold on the chorus  ');
    expect(list[0]?.cue).toBe('Hold on the chorus');
    expect(buildOperatorView(initialPresenter(), list, lookup).outline[0]?.cue).toBe('Hold on the chorus');
    list = setCue(list, 'a', '   ');
    expect(list[0]).toEqual({ id: 'a', kind: 'song', songId: 'grace' });
  });

  it('turns the operator view into what the screen shows', () => {
    const live = buildOperatorView(run(initialPresenter(), { type: 'next' }), setlist, lookup);
    expect(live.screen.kind).toBe('lyrics');
    expect(buildOperatorView(initialPresenter(), setlist, lookup).screen.kind).toBe('logo');
    expect(lyricsToSlideView(null)).toBeNull();
    expect(lyricsToSlideView(live.current)?.kind).toBe('lyrics');
  });

  it('builds the stage view from the operator view', () => {
    const op = buildOperatorView(run(initialPresenter(), { type: 'jump', itemIndex: 0, sectionIndex: 0 }), setlist, lookup);
    const stage = buildStageView(op, EMPTY_TIMERS.clock);
    expect(stage.songTitle).toBe('Amazing Grace');
    expect(stage.lines[0]).toBe('Amazing grace, how sweet the sound,');
    expect(stage.nextLabel).toContain('Verse 2');
    expect(stage.nextLines[0]).toBe("'Twas grace that taught my heart to fear,");
    expect(buildStageView(buildOperatorView(initialPresenter(), [], lookup), EMPTY_TIMERS.clock)).toMatchObject({ lines: [], nextLabel: null });
  });
});

describe('views', () => {
  it('shows the current slide, the next slide and an outline', () => {
    const s = run(initialPresenter(), { type: 'jump', itemIndex: 0, sectionIndex: 1 });
    const op = buildOperatorView(s, setlist, lookup);
    expect(op.current?.sectionLabel).toBe('Verse 2');
    expect(op.next?.songTitle).toBe('Be Thou My Vision');
    expect(op.outline.map((o) => o.title)).toEqual(['Amazing Grace', 'Be Thou My Vision']);
    expect(op.outline[0]?.sections.map((x) => x.active)).toEqual([false, true]);

    const projector = buildProjectorView(s, setlist, lookup);
    expect(projector.kind).toBe('lyrics');
  });

  it('shows no next slide at the very end', () => {
    const frames = flattenFrames(setlist, lookup);
    const last = frames[frames.length - 1];
    if (!last) throw new Error('no frames');
    const op = buildOperatorView({ cursor: last, mode: 'live' }, setlist, lookup);
    expect(op.next).toBeNull();
  });

  it('falls back to the logo when nothing is in the setlist', () => {
    const s: PresenterState = { cursor: initialPresenter().cursor, mode: 'live' };
    expect(buildProjectorView(s, [], lookup).kind).toBe('logo');
  });
});

