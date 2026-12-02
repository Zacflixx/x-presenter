import type { SetlistItem } from './types';

export function addSong(list: readonly SetlistItem[], songId: string, itemId: string): SetlistItem[] {
  return [...list, { id: itemId, songId }];
}

/** Sets or clears (empty text) the cue note on one item. */
export function setCue(list: readonly SetlistItem[], itemId: string, cue: string): SetlistItem[] {
  const text = cue.trim().slice(0, 300);
  return list.map((item) => {
    if (item.id !== itemId) return item;
    return text === '' ? { id: item.id, songId: item.songId } : { ...item, cue: text };
  });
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
