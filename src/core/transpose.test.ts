import { describe, expect, it } from 'vitest';
import { parseSong } from './parser';
import { hasChords, songKeyOf, transposeChord, transposeKey, transposeSource, usesFlats } from './transpose';

describe('transposeChord', () => {
  it('moves the root, keeps the rest, and moves a bass note too', () => {
    expect(transposeChord('G', 2, false)).toBe('A');
    expect(transposeChord('Am7', 2, false)).toBe('Bm7');
    expect(transposeChord('D/F#', 2, false)).toBe('E/G#');
    expect(transposeChord('Bbsus4', 2, true)).toBe('Csus4');
    expect(transposeChord('F#m7b5', 1, false)).toBe('Gm7b5');
    expect(transposeChord('C', -1, true)).toBe('B');
    expect(transposeChord('C', 1, true)).toBe('Db');
    expect(transposeChord('C', 1, false)).toBe('C#');
    expect(transposeChord('Ebmaj7/Bb', -3, false)).toBe('Cmaj7/G');
    expect(transposeChord('G', 12, false)).toBe('G');
    expect(transposeChord('G', -14, true)).toBe('F');
  });
});

describe('keys', () => {
  it('spells keys the usual way', () => {
    expect(transposeKey('G', 2)).toBe('A');
    expect(transposeKey('G', 3)).toBe('Bb');
    expect(transposeKey('C', 1)).toBe('Db');
    expect(transposeKey('E', 2)).toBe('F#');
    expect(transposeKey('Am', 5)).toBe('Dm');
    expect(transposeKey('Em', 2)).toBe('F#m');
    expect(transposeKey('nonsense', 2)).toBe('nonsense');
  });
  it('knows which keys use flats', () => {
    expect(['F', 'Bb', 'Eb', 'Dm', 'Gm'].every(usesFlats)).toBe(true);
    expect(['G', 'D', 'A', 'Em', 'Bm', 'C'].some(usesFlats)).toBe(false);
  });
});

// An invented song.
const SONG = '{title: Morning Light}\n{key: G}\nVerse 1\n[G]Morning light on the [D/F#]hill\n[Em7]Birds are waking [C]still [softly]\n\nChorus\n[C]Sing it [D]out, [G]sing';

describe('transposeSource', () => {
  it('moves every chord and the key, leaving the words and [softly] alone', () => {
    const up = transposeSource(SONG, 3);
    expect(up).toContain('{key: Bb}');
    expect(up).toContain('[Bb]Morning light on the [F/A]hill');
    expect(up).toContain('[Gm7]Birds are waking [Eb]still [softly]');
    expect(up).toContain('[Eb]Sing it [F]out, [Bb]sing');
    // The slides read the same.
    const lines = (s: string): string[] => parseSong(s).sections.flatMap((x) => x.slides.flatMap((y) => y.lines));
    expect(lines(up)).toEqual(lines(SONG));
  });
  it('goes back to the start when moved down again', () => {
    expect(transposeSource(transposeSource(SONG, 2), -2)).toBe(SONG);
    expect(transposeSource(SONG, 0)).toBe(SONG);
    expect(transposeSource(SONG, 12)).toBe(SONG);
  });
  it('works out the key from the first chord when there is no {key} line, and leaves songs without chords alone', () => {
    const noKey = 'Verse 1\n[Am]One [F]two [C]three';
    expect(songKeyOf(noKey)).toBe('Am');
    expect(transposeSource(noKey, 5)).toBe('Verse 1\n[Dm]One [Bb]two [F]three');
    expect(hasChords(noKey)).toBe(true);
    const plain = 'Verse 1\nNo chords here [quietly]';
    expect(hasChords(plain)).toBe(false);
    expect(songKeyOf(plain)).toBeNull();
    expect(transposeSource(plain, 2)).toBe(plain);
  });
});
