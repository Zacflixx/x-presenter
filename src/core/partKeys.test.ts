import { describe, expect, it } from 'vitest';
import { isPartKey, nextPartWithKey, partKeyOf, PART_KEYS } from './partKeys';

const SECTIONS = [
  { index: 0, kind: 'verse' as const },
  { index: 1, kind: 'chorus' as const },
  { index: 2, kind: 'verse' as const },
  { index: 3, kind: 'chorus' as const },
  { index: 4, kind: 'bridge' as const }
];

describe('part keys', () => {
  it('never uses a letter the app already uses for a control', () => {
    for (const letter of Object.values(PART_KEYS)) {
      expect(['B', 'C', 'L', 'S']).not.toContain(letter);
    }
    expect(partKeyOf('chorus')).toBe('H');
    expect(partKeyOf('bridge')).toBe('R');
    expect(isPartKey('V')).toBe(true);
    expect(isPartKey('C')).toBe(false);
  });

  it('moves to the next part of that kind, and wraps round', () => {
    expect(nextPartWithKey(SECTIONS, 0, 'V')).toBe(2);
    expect(nextPartWithKey(SECTIONS, 2, 'V')).toBe(0);
    expect(nextPartWithKey(SECTIONS, 0, 'H')).toBe(1);
    expect(nextPartWithKey(SECTIONS, 3, 'H')).toBe(1);
    expect(nextPartWithKey(SECTIONS, 4, 'R')).toBe(4);
  });

  it('does nothing when the song has no part of that kind', () => {
    expect(nextPartWithKey(SECTIONS, 0, 'T')).toBeNull();
  });
});
