/**
 * Follow along: decides when to move to the next slide from the words a speech engine hears.
 * Pure code. It only ever stays or goes on one or two slides (never back, never a big jump), and it
 * waits a moment between moves, so a wrong guess does little harm. Going back is left to the operator.
 */

const TAIL_WORDS = 14;
const HISTORY_WORDS = 40;
/** Quiet time after a move, so one sung line cannot move the slide twice. */
export const COOLDOWN_MS = 1800;
/** After this long without a word, what was heard before is forgotten. */
const FORGET_MS = 12000;

export interface FollowState {
  /** Words from finished phrases. */
  readonly history: readonly string[];
  /** Words from the phrase still being recognised. */
  readonly partial: readonly string[];
  readonly lastMoveMs: number;
  readonly lastHeardMs: number;
  /** Words of the phrase being recognised that were already used for a move, so they cannot count twice. */
  readonly consumed: number;
}

export const START_FOLLOW: FollowState = { history: [], partial: [], lastMoveMs: -COOLDOWN_MS, lastHeardMs: 0, consumed: 0 };

export type FollowMove = 0 | 1 | 2;

export interface FollowResult {
  readonly state: FollowState;
  readonly move: FollowMove;
}

/** Lower-case words with punctuation removed. */
export function wordsOf(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/['’]/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w !== '');
}

/** Words close enough to count as the same: equal, or one letter wrong in a longer word. */
function same(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length < 5 || b.length < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let misses = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
    } else {
      misses++;
      if (misses > 1) return false;
      if (a.length === b.length) {
        i++;
        j++;
      } else if (a.length > b.length) i++;
      else j++;
    }
  }
  return misses + (a.length - i) + (b.length - j) <= 1;
}

/** Short common words say little about where we are, so they count for less. */
function weight(word: string): number {
  return Math.min(word.length, 6) - (word.length <= 3 ? 1 : 0);
}

/** How much of `heard` (by weight) appears, in order, in `slide`. 0 to 1. */
export function similarity(heard: readonly string[], slide: readonly string[]): number {
  if (heard.length === 0 || slide.length === 0) return 0;
  const rows = heard.length + 1;
  const cols = slide.length + 1;
  const table: number[] = new Array<number>(rows * cols).fill(0);
  const at = (r: number, c: number): number => table[r * cols + c] ?? 0;
  for (let r = 1; r < rows; r++) {
    for (let c = 1; c < cols; c++) {
      const h = heard[r - 1] ?? '';
      const s = slide[c - 1] ?? '';
      const diagonal = same(h, s) ? at(r - 1, c - 1) + weight(h) : 0;
      table[r * cols + c] = Math.max(diagonal, at(r - 1, c), at(r, c - 1));
    }
  }
  const total = heard.reduce((sum, w) => sum + weight(w), 0);
  return total === 0 ? 0 : at(rows - 1, cols - 1) / total;
}

/** The last few words of a slide: if these have just been sung, the slide is finished. */
function endOf(slide: readonly string[]): readonly string[] {
  return slide.slice(-4);
}

/**
 * Takes what the engine has heard and decides whether to move.
 * `slides` are the texts of the slides in order, `index` the one on screen.
 */
export function hear(state: FollowState, text: string, final: boolean, slides: readonly string[], index: number, nowMs: number): FollowResult {
  const all = wordsOf(text);
  const stale = nowMs - state.lastHeardMs > FORGET_MS;
  const history = stale ? [] : state.history;
  // A phrase grows as it is recognised; a shorter one means a new phrase has started.
  const consumed = stale || all.length < state.consumed ? 0 : state.consumed;
  const words = all.slice(consumed);
  let next: FollowState = final
    ? { ...state, history: [...history, ...words].slice(-HISTORY_WORDS), partial: [], lastHeardMs: nowMs, consumed: 0 }
    : { ...state, history, partial: words, lastHeardMs: words.length > 0 ? nowMs : state.lastHeardMs, consumed };
  if (nowMs - state.lastMoveMs < COOLDOWN_MS || index < 0 || index >= slides.length) return { state: next, move: 0 };

  const tail = [...next.history, ...next.partial].slice(-TAIL_WORDS);
  const heardWeight = tail.reduce((sum, w) => sum + weight(w), 0);
  if (heardWeight < 8) return { state: next, move: 0 };

  const slideWords = (i: number): readonly string[] => wordsOf(slides[i] ?? '');
  const here = slideWords(index);
  const score = (i: number): number => (i >= 0 && i < slides.length ? similarity(tail, slideWords(i)) : 0);
  const recent = tail.slice(-6);
  const finished = similarity(endOf(here), recent) >= 0.75 && endOf(here).length >= 3;

  const hereScore = score(index);
  const onScore = score(index + 1);
  const skipScore = score(index + 2);

  let move: FollowMove = 0;
  if (skipScore >= 0.7 && skipScore > onScore + 0.2 && skipScore > hereScore + 0.2) move = 2;
  else if (onScore >= 0.55 && onScore > hereScore + 0.1) move = 1;
  else if (finished && slideWords(index + 1).length > 0) move = 1;

  if (move !== 0) next = { ...next, history: [], partial: [], lastMoveMs: nowMs, consumed: final ? 0 : all.length };
  return { state: next, move };
}
