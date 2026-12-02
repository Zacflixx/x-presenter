import { describe, expect, it } from 'vitest';
import { parseLabelLine, shortLabel } from './labels';
import { detectFormat, parseSong, stripChords } from './parser';
import { splitIntoSlides } from './slides';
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
