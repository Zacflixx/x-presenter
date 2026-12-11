/**
 * Moving a song's chords up or down (transposing). Pure code.
 * Works on ChordPro text: every [chord] and the {key: ...} line move together, so the lyrics are never touched.
 */
import { isChord } from './parser';

const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

/** Keys that are written with flats (F major, Bb major, D minor and so on). */
const FLAT_MAJOR = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb']);
const FLAT_MINOR = new Set(['D', 'G', 'C', 'F', 'Bb', 'Eb']);

function noteIndex(note: string): number {
  const i = SHARPS.indexOf(note);
  return i >= 0 ? i : FLATS.indexOf(note);
}

function shift(note: string, steps: number, flats: boolean): string {
  const i = noteIndex(note);
  if (i < 0) return note;
  return (flats ? FLATS : SHARPS)[(((i + steps) % 12) + 12) % 12] ?? note;
}

/** Whether a key (such as "F", "Bb" or "Dm") is written with flats. */
export function usesFlats(key: string): boolean {
  const m = /^([A-G][#b]?)(m?)$/.exec(key.trim());
  if (!m) return false;
  const root = m[1] ?? '';
  return m[2] === 'm' ? FLAT_MINOR.has(root) : FLAT_MAJOR.has(root);
}

/** A key moved by `steps` semitones, spelled the way musicians usually write it (Bb rather than A#). */
export function transposeKey(key: string, steps: number): string {
  const m = /^([A-G][#b]?)(m?)$/.exec(key.trim());
  if (!m) return key;
  const minor = m[2] === 'm';
  const sharp = shift(m[1] ?? '', steps, false);
  const flat = shift(m[1] ?? '', steps, true);
  // Pick whichever spelling is the usual key (F# rather than Gb, Bb rather than A#).
  if (sharp === flat) return `${sharp}${minor ? 'm' : ''}`;
  const commonSharpMajor = new Set(['G', 'D', 'A', 'E', 'B', 'F#']);
  const commonSharpMinor = new Set(['E', 'B', 'F#', 'C#', 'G#', 'A']);
  if (minor ? commonSharpMinor.has(sharp) : commonSharpMajor.has(sharp)) return `${sharp}${minor ? 'm' : ''}`;
  return `${flat}${minor ? 'm' : ''}`;
}

/** One chord, such as "Am7", "D/F#" or "Bbsus4", moved by `steps` semitones. */
export function transposeChord(chord: string, steps: number, flats: boolean): string {
  const m = /^([A-G][#b]?)(.*)$/.exec(chord.trim());
  if (!m) return chord;
  const root = m[1] ?? '';
  let rest = m[2] ?? '';
  let bass = '';
  const slash = /^(.*)\/([A-G][#b]?)$/.exec(rest);
  if (slash) {
    rest = slash[1] ?? '';
    bass = `/${shift(slash[2] ?? '', steps, flats)}`;
  }
  return `${shift(root, steps, flats)}${rest}${bass}`;
}

/** The key a song is in: its {key: ...} line, or failing that its first chord. Null when it has no chords. */
export function songKeyOf(source: string): string | null {
  const directive = /^\s*\{\s*key\s*:\s*([^}]*)\}/im.exec(source)?.[1]?.trim();
  if (directive && /^[A-G][#b]?m?$/.test(directive)) return directive;
  for (const m of source.matchAll(/\[([^\]]*)\]/g)) {
    const inner = (m[1] ?? '').trim();
    if (isChord(inner)) {
      const root = /^([A-G][#b]?)(m(?!aj))?/.exec(inner);
      if (root) return `${root[1] ?? ''}${root[2] ? 'm' : ''}`;
    }
  }
  return null;
}

/** True when the song text has any [chords] to move. */
export function hasChords(source: string): boolean {
  for (const m of source.matchAll(/\[([^\]]*)\]/g)) if (isChord(m[1] ?? '')) return true;
  return false;
}

/**
 * Moves every chord in a song by `steps` semitones (positive is up) and updates its {key: ...} line.
 * Text in square brackets that is not a chord, such as [softly], is left alone, and so are the words.
 */
export function transposeSource(source: string, steps: number): string {
  const n = Math.round(steps) % 12;
  if (n === 0) return source;
  const from = songKeyOf(source);
  const to = from ? transposeKey(from, n) : null;
  const flats = to ? usesFlats(to) : n < 0;
  const moved = source.replace(/\[([^\]]*)\]/g, (whole, inner: string) => (isChord(inner) ? `[${transposeChord(inner, n, flats)}]` : whole));
  return to ? moved.replace(/^(\s*\{\s*key\s*:\s*)([^}]*)(\})/im, (_w, a: string, _b: string, c: string) => `${a}${to}${c}`) : moved;
}
