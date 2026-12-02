import { describe, expect, it } from 'vitest';
import { COOLDOWN_MS, hear, similarity, START_FOLLOW, wordsOf } from './follow';
import type { FollowState } from './follow';

// Invented lyrics.
const slides = [
  'Morning light on the quiet hill\nBirds are waking, the world is still',
  'Carry me over the silver stream\nTo the green fields of a waking dream',
  'Sing it out, sing it out\nLet the whole wide valley hear',
  'Bring the lanterns, bring the bread\nWelcome home, the table is spread'
];

function run(lines: readonly string[], startIndex = 0, startMs = 10000): { index: number; moves: number[] } {
  let state: FollowState = START_FOLLOW;
  let index = startIndex;
  let now = startMs;
  const moves: number[] = [];
  for (const line of lines) {
    now += 2500;
    const r = hear(state, line, true, slides, index, now);
    state = r.state;
    if (r.move !== 0) {
      index += r.move;
      moves.push(r.move);
    }
  }
  return { index, moves };
}

describe('wordsOf', () => {
  it('lower-cases and drops punctuation', () => {
    expect(wordsOf("Don't stop, Believing!")).toEqual(['dont', 'stop', 'believing']);
  });
});

describe('similarity', () => {
  it('is high for the same words and low for others', () => {
    const a = wordsOf(slides[1] ?? '');
    expect(similarity(a, a)).toBe(1);
    expect(similarity(a, wordsOf(slides[3] ?? ''))).toBeLessThan(0.3);
    expect(similarity([], a)).toBe(0);
  });
  it('forgives one wrong letter in a long word, but not in a short one', () => {
    expect(similarity(['quiet'], ['quite'])).toBe(0);
    expect(similarity(['valley'], ['valle'])).toBeGreaterThan(0.9);
    expect(similarity(['hill'], ['hall'])).toBe(0);
  });
});

describe('hear', () => {
  it('stays while the current slide is still being sung', () => {
    expect(run(['morning light on the quiet hill']).moves).toEqual([]);
  });
  it('moves on when the slide is finished', () => {
    expect(run(['morning light on the quiet hill', 'birds are waking the world is still']).moves).toEqual([1]);
  });
  it('moves on when the next slide starts', () => {
    expect(run(['carry me over the silver stream to the green']).moves).toEqual([1]);
  });
  it('follows a whole song, even with some words wrong', () => {
    const song = [
      'morning light on the quiet hill',
      'birds are waking the world is still',
      'carry me over the silver stream',
      'to the green fields of a waking dream',
      'sing it out sing it out',
      'let the whole wide valley hear',
      'bring the lanterns bring the bread',
      'welcome home the table is spread'
    ];
    const r = run(song);
    expect(r.index).toBe(3);
    expect(r.moves.every((m) => m === 1)).toBe(true);
  });
  it('does not move on noise, talking or a few common words', () => {
    expect(run(['and the and the', 'thank you everyone please sit down', 'the the the']).moves).toEqual([]);
  });
  it('waits between moves', () => {
    const first = hear(START_FOLLOW, 'morning light on the quiet hill birds are waking the world is still', true, slides, 0, 10000);
    expect(first.move).toBe(1);
    const again = hear(first.state, 'carry me over the silver stream to the green fields of a waking dream', true, slides, 1, 10000 + COOLDOWN_MS - 100);
    expect(again.move).toBe(0);
  });
  it('never goes back by itself', () => {
    const r = run(['morning light on the quiet hill birds are waking the world is still'], 1);
    expect(r.moves).toEqual([]);
  });
  it('does not count the same words twice while one phrase is still growing', () => {
    let state: FollowState = START_FOLLOW;
    const a = hear(state, 'morning light on the quiet hill birds are waking the world is still', false, slides, 0, 10000);
    expect(a.move).toBe(1);
    state = a.state;
    // The same phrase keeps growing; the old words must not push the slide on again.
    const b = hear(state, 'morning light on the quiet hill birds are waking the world is still carry me', false, slides, 1, 13000);
    expect(b.move).toBe(0);
  });
  it('never moves past the end or from a bad index', () => {
    expect(run(['welcome home the table is spread bring the lanterns bring the bread'], 3).index).toBe(3);
    expect(hear(START_FOLLOW, 'anything at all here please', true, slides, 99, 5000).move).toBe(0);
    expect(hear(START_FOLLOW, 'anything', true, [], 0, 5000).move).toBe(0);
  });
  it('forgets old words after a long silence', () => {
    const a = hear(START_FOLLOW, 'carry me over', true, slides, 0, 1000);
    const b = hear(a.state, 'x', true, slides, 0, 60000);
    expect(b.state.history).toEqual(['x']);
  });
});
