import type { SectionKind } from './types';

/**
 * One plain letter for each kind of part (verse, chorus and so on), so a key jumps to the next part of that kind.
 * B, C, L and S are left out: the app already uses them for Blank, Clear, Logo and Share. Chorus is H (cHorus)
 * and bridge is R (bRidge).
 */
export const PART_KEYS: Readonly<Record<SectionKind, string>> = {
  verse: 'V',
  chorus: 'H',
  prechorus: 'P',
  bridge: 'R',
  tag: 'T',
  intro: 'I',
  outro: 'O',
  other: 'N'
};

/** The letter that jumps to a part of this kind. */
export function partKeyOf(kind: SectionKind): string {
  return PART_KEYS[kind];
}

/** Whether a key press (already upper-cased) is one of the part letters. */
export function isPartKey(letter: string): boolean {
  return Object.values(PART_KEYS).includes(letter);
}

/**
 * The part to jump to for a letter: the next part of that kind after the current one, wrapping round, so
 * pressing V again moves Verse 1, Verse 2, Verse 3 in turn. Null when the song has no part of that kind.
 */
export function nextPartWithKey(sections: readonly { readonly index: number; readonly kind: SectionKind }[], current: number, letter: string): number | null {
  const matches = sections.filter((s) => partKeyOf(s.kind) === letter);
  if (matches.length === 0) return null;
  const after = matches.find((s) => s.index > current);
  return (after ?? matches[0])?.index ?? null;
}
