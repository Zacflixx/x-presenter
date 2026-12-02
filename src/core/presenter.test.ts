import { describe, expect, it } from 'vitest';
import { applyPresenterCommand, flattenFrames, initialPresenter, reconcile } from './presenter';
import type { PresenterCommand, PresenterState } from './presenter';
import { addSong, moveItem, removeItem, removeSong } from './setlist';
import { AMAZING_GRACE_PLAIN, BE_THOU_MY_VISION_CHORDPRO, lookupOf, makeSong } from './testSongs';
import type { SetlistItem } from './types';
import { buildOperatorView, buildProjectorView } from './view';

const grace = makeSong('grace', AMAZING_GRACE_PLAIN, 'Amazing Grace');
const vision = makeSong('vision', BE_THOU_MY_VISION_CHORDPRO);
const lookup = lookupOf(grace, vision);
const setlist: SetlistItem[] = [
  { id: 'a', songId: 'grace' },
  { id: 'b', songId: 'vision' }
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
