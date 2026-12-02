import { describe, expect, it } from 'vitest';
import { replaceSlideText } from './edit';
import { parseSong } from './parser';

// Invented words.
const PLAIN = 'Verse 1\nMorning light on the hill\nBirds are waking still\n\nChorus\nSing it out\nSing it out';
const CHORDPRO = '{title: Morning}\n{author: A. Writer}\nVerse 1\n[G]Morning light on the [D]hill\n[Em]Birds are waking [C]still\n\n{start_of_chorus}\n[G]Sing it out\n{end_of_chorus}';

describe('slides remember their lines', () => {
  it('records where each slide came from, in plain and ChordPro songs', () => {
    const plain = parseSong(PLAIN);
    expect(plain.sections.map((s) => s.slides.map((x) => x.src))).toEqual([[[1, 2]], [[5, 6]]]);
    const pro = parseSong(CHORDPRO);
    expect(pro.sections.map((s) => s.slides.map((x) => x.src))).toEqual([[[3, 4]], [[7]]]);
  });
  it('splits long sections into slides that each know their own lines', () => {
    const song = parseSong('Verse 1\nl1\nl2\nl3\nl4\nl5\nl6', { maxLinesPerSlide: 3 });
    expect(song.sections[0]?.slides.map((s) => s.src)).toEqual([[1, 2, 3], [4, 5, 6]]);
  });
});

describe('replaceSlideText', () => {
  it('changes only that slide, leaving headings and other slides alone', () => {
    const out = replaceSlideText(PLAIN, [1, 2], 'Morning light on the hills\nBirds are waking up');
    expect(out).toBe('Verse 1\nMorning light on the hills\nBirds are waking up\n\nChorus\nSing it out\nSing it out');
    const song = parseSong(out ?? '');
    expect(song.sections.map((s) => s.label)).toEqual(['Verse 1', 'Chorus']);
  });
  it('keeps chords when they are typed, and directives and the other slides', () => {
    const out = replaceSlideText(CHORDPRO, [3, 4], '[G]Morning light on the [D]hill\n[Em]Birds are waking [C]now');
    const song = parseSong(out ?? '');
    expect(song.author).toBe('A. Writer');
    expect(song.sections[0]?.slides[0]?.lines).toEqual(['Morning light on the hill', 'Birds are waking now']);
    expect(song.sections[0]?.slides[0]?.chords?.[1]?.map((c) => c.name)).toEqual(['Em', 'C']);
    expect(song.sections[1]?.slides[0]?.lines).toEqual(['Sing it out']);
  });
  it('can add and remove lines, and ignores blank lines and trailing spaces', () => {
    expect(replaceSlideText(PLAIN, [5, 6], 'Sing it out  \n\n  \nSing it again\nOne more')).toBe('Verse 1\nMorning light on the hill\nBirds are waking still\n\nChorus\nSing it out\nSing it again\nOne more');
    expect(replaceSlideText(PLAIN, [5, 6], 'Just one')).toBe('Verse 1\nMorning light on the hill\nBirds are waking still\n\nChorus\nJust one');
  });
  it('keeps Windows line endings', () => {
    const out = replaceSlideText(PLAIN.replace(/\n/g, '\r\n'), [1, 2], 'A\nB');
    expect(out).toBe('Verse 1\r\nA\r\nB\r\n\r\nChorus\r\nSing it out\r\nSing it out');
  });
  it('refuses empty text and lines that do not fit the song', () => {
    expect(replaceSlideText(PLAIN, [1, 2], '   \n  ')).toBeNull();
    expect(replaceSlideText(PLAIN, [], 'x')).toBeNull();
    expect(replaceSlideText(PLAIN, [1, 99], 'x')).toBeNull();
    expect(replaceSlideText(PLAIN, [2, 1], 'x')).toBeNull();
    expect(replaceSlideText(PLAIN, [-1], 'x')).toBeNull();
  });
  it('stops a very long paste at a sensible number of lines', () => {
    const out = replaceSlideText(PLAIN, [1, 2], Array.from({ length: 50 }, (_, i) => `line ${i}`).join('\n')) ?? '';
    expect(out.split('\n').filter((l) => l.startsWith('line '))).toHaveLength(14);
  });
});
