import type { SetlistItem } from './types';

export function addSong(list: readonly SetlistItem[], songId: string, itemId: string): SetlistItem[] {
  return [...list, { id: itemId, songId }];
}

export function removeItem(list: readonly SetlistItem[], itemId: string): SetlistItem[] {
  return list.filter((item) => item.id !== itemId);
}

export function removeSong(list: readonly SetlistItem[], songId: string): SetlistItem[] {
  return list.filter((item) => item.songId !== songId);
}

/** Moves an item up (-1) or down (+1). Out-of-range moves leave the list unchanged. */
export function moveItem(list: readonly SetlistItem[], itemId: string, delta: -1 | 1): SetlistItem[] {
  const from = list.findIndex((item) => item.id === itemId);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= list.length) return [...list];
  const copy = [...list];
  const moved = copy[from];
  const other = copy[to];
  if (!moved || !other) return copy;
  copy[from] = other;
  copy[to] = moved;
  return copy;
}
