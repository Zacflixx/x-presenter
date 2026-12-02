import { describe, expect, it } from 'vitest';
import { parseLabelLine, shortLabel } from './labels';
import { detectFormat, parseSong, splitChordLine, stripChords } from './parser';
import { clampLines, splitIntoSlides } from './slides';
import { AMAZING_GRACE_PLAIN, BE_THOU_MY_VISION_CHORDPRO } from './testSongs';

describe('splitIntoSlides', () => {
  it('keeps short sections on one slide', () => {
    expect(splitIntoSlides(['a', 'b', 'c', 'd'], 4)).toHaveLength(1);
  });
  it('splits evenly rather than leaving an orphan line', () => {
    const slides = splitIntoSlides(['1', '2', '3', '4', '5', '6'], 4);
    expect(slides.map((s) => s.lines.length)).toEqual([3, 3]);
  });
  it('drops blank lines and returns nothing for empty input', () => {
    expect(splitIntoSlides(['', '  '], 4)).toEqual([]);
  });
});

describe('parseLabelLine', () => {
  it.each([
    ['Verse 1', 'Verse 1', 'verse'],
    ['[Chorus]', 'Chorus', 'chorus'],
    ['bridge:', 'Bridge', 'bridge'],
    ['v2', 'Verse 2', 'verse'],
    ['Pre-Chorus', 'Pre-chorus', 'prechorus'],
    ['(Outro)', 'Outro', 'outro']
  ])('recognises %s', (input, label, kind) => {
    expect(parseLabelLine(input)).toEqual({ label, kind });
  });
  it('does not mistake lyrics for headings', () => {
    expect(parseLabelLine('Amazing grace, how sweet the sound,')).toBeNull();
    expect(parseLabelLine('Verse of love')).toBeNull();
    expect(parseLabelLine('c')).toBeNull();
  });
});

describe('shortLabel', () => {
  it('makes chip text', () => {
    expect(shortLabel('Verse 2', 'verse')).toBe('V2');
    expect(shortLabel('Chorus', 'chorus')).toBe('C');
    expect(shortLabel('Chorus 2', 'chorus')).toBe('C2');
    expect(shortLabel('Bridge', 'bridge')).toBe('B');
    expect(shortLabel('Outro', 'outro')).toBe('E');
    expect(shortLabel('Interlude', 'other')).toBe('Interlude');
    expect(shortLabel('A very long custom heading', 'other')).toBe('A ');
  });
});

describe('chords', () => {
  it('strips chords but keeps other brackets', () => {
    expect(stripChords('Be [D]Thou my [G]Vision [Am7]now')).toBe('Be Thou my Vision now');
    expect(stripChords('Hello [softly] there')).toBe('Hello [softly] there');
    expect(stripChords('Mid[G]word')).toBe('Midword');
    expect(stripChords('[G] [C] [D]')).toBe('');
  });
  it('detects the format', () => {
    expect(detectFormat(AMAZING_GRACE_PLAIN)).toBe('plain');
    expect(detectFormat(BE_THOU_MY_VISION_CHORDPRO)).toBe('chordpro');
    expect(detectFormat('[G]Hello [C]world')).toBe('chordpro');
    expect(detectFormat('[Chorus]\nLa la la')).toBe('plain');
  });
});

describe('parseSong (plain lyrics)', () => {
  const song = parseSong(AMAZING_GRACE_PLAIN, { title: 'Amazing Grace' });
  it('reads headings as sections', () => {
    expect(song.title).toBe('Amazing Grace');
    expect(song.sections.map((s) => s.label)).toEqual(['Verse 1', 'Verse 2']);
    expect(song.sections[0]?.slides[0]?.lines[0]).toBe('Amazing grace, how sweet the sound,');
  });
  it('numbers unlabelled blocks', () => {
    const parsed = parseSong('One\nTwo\n\nThree\nFour\n\nChorus\nLa\nLa');
    expect(parsed.sections.map((s) => s.label)).toEqual(['Verse 1', 'Verse 2', 'Chorus']);
  });
  it('keeps a heading followed by a blank line attached to the next block', () => {
    const parsed = parseSong('Chorus\n\nLa la\nLa la');
    expect(parsed.sections.map((s) => s.label)).toEqual(['Chorus']);
  });
  it('splits long sections into several slides', () => {
    const lines = Array.from({ length: 8 }, (_, i) => `Line ${i + 1}`).join('\n');
    const parsed = parseSong(lines);
    expect(parsed.sections[0]?.slides).toHaveLength(2);
  });
  it('copes with Windows line endings, a byte order mark and empty input', () => {
    expect(parseSong('﻿Verse 1\r\nHello\r\nWorld').sections[0]?.slides[0]?.lines).toEqual(['Hello', 'World']);
    expect(parseSong('').sections).toEqual([]);
    expect(parseSong('   \n\n').title).toBe('Untitled song');
  });
});

describe('chord positions', () => {
  it('keeps each chord at the place it was written, in the tidied text', () => {
    expect(splitChordLine('Be [D]Thou my [G]Vision')).toEqual({
      text: 'Be Thou my Vision',
      chords: [
        { at: 3, name: 'D' },
        { at: 11, name: 'G' }
      ]
    });
    expect(splitChordLine('[G]Amazing  [C]grace ').chords).toEqual([
      { at: 0, name: 'G' },
      { at: 8, name: 'C' }
    ]);
    expect(splitChordLine('Mid[Am7]word')).toEqual({ text: 'Midword', chords: [{ at: 3, name: 'Am7' }] });
  });
  it('leaves other brackets alone, drops chord-only lines, and clamps a chord at the end', () => {
    expect(splitChordLine('Hello [softly] there').text).toBe('Hello [softly] there');
    expect(splitChordLine('[G] [C] [D]')).toEqual({ text: '', chords: [] });
    expect(splitChordLine('Amen [G]')).toEqual({ text: 'Amen', chords: [{ at: 4, name: 'G' }] });
  });
  it('carries chords onto the slides, only when the song has chords', () => {
    const song = parseSong('{title: T}\nVerse 1\nBe [D]Thou my [G]Vision\nPlain line\n');
    const slide = song.sections[0]?.slides[0];
    expect(slide?.lines).toEqual(['Be Thou my Vision', 'Plain line']);
    expect(slide?.chords?.[0]).toEqual([
      { at: 3, name: 'D' },
      { at: 11, name: 'G' }
    ]);
    expect(slide?.chords?.[1]).toEqual([]);
    expect(parseSong('Verse 1\nNo chords here\n').sections[0]?.slides[0]).not.toHaveProperty('chords');
  });
});

describe('lines per slide (Reflow)', () => {
  const eight = Array.from({ length: 8 }, (_, i) => `Line ${i + 1}`).join('\n');
  it('changes how many slides a section makes', () => {
    expect(parseSong(eight).sections[0]?.slides).toHaveLength(2);
    expect(parseSong(eight, { maxLinesPerSlide: 2 }).sections[0]?.slides).toHaveLength(4);
    expect(parseSong(eight, { maxLinesPerSlide: 8 }).sections[0]?.slides).toHaveLength(1);
    expect(parseSong(eight, { maxLinesPerSlide: 1 }).sections[0]?.slides.every((s) => s.lines.length === 1)).toBe(true);
  });
  it('keeps chords with their lines when slides are re-split', () => {
    const source = Array.from({ length: 4 }, (_, i) => `[G]Line ${i + 1}`).join('\n');
    const slides = parseSong(source, { maxLinesPerSlide: 2 }).sections[0]?.slides ?? [];
    expect(slides).toHaveLength(2);
    expect(slides.map((s) => s.chords?.length)).toEqual([2, 2]);
  });
  it('limits the setting to a sensible range', () => {
    expect(clampLines(0)).toBe(1);
    expect(clampLines(99)).toBe(8);
    expect(clampLines(3.4)).toBe(3);
    expect(clampLines(Number.NaN)).toBe(4);
  });
});

describe('parseSong (ChordPro)', () => {
  const song = parseSong(BE_THOU_MY_VISION_CHORDPRO);
  it('reads metadata', () => {
    expect(song.title).toBe('Be Thou My Vision');
    expect(song.key).toBe('D');
  });
  it('builds sections from environments and strips chords', () => {
    expect(song.sections.map((s) => s.label)).toEqual(['Verse 1', 'Chorus', 'Verse 2', 'Chorus']);
    expect(song.sections[0]?.slides[0]?.lines[0]).toBe('Be Thou my Vision, O Lord of my heart;');
  });
  it('repeats the chorus for {chorus}', () => {
    expect(song.sections[3]?.slides).toEqual(song.sections[1]?.slides);
  });
  it('lets an explicit title win', () => {
    expect(parseSong(BE_THOU_MY_VISION_CHORDPRO, { title: 'My title' }).title).toBe('My title');
  });
  it('supports comment headings and short directives', () => {
    const parsed = parseSong('{t: Test}\n{c: Verse 1}\n[C]One [G]two\n\n{soc}\n[C]Three\n{eoc}');
    expect(parsed.sections.map((s) => s.label)).toEqual(['Verse 1', 'Chorus']);
  });
  it('ignores tab blocks and comments', () => {
    const parsed = parseSong('{title: T}\n# a comment\n{start_of_tab}\ne|--0--|\n{end_of_tab}\n[C]Hello\nWorld');
    expect(parsed.sections).toHaveLength(1);
    expect(parsed.sections[0]?.slides[0]?.lines).toEqual(['Hello', 'World']);
  });
});
