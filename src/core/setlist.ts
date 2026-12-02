import { itemFromDraft } from './decks';
import type { Background, ItemDraft, SetlistItem } from './types';

export function addSong(list: readonly SetlistItem[], songId: string, itemId: string): SetlistItem[] {
  return [...list, { id: itemId, kind: 'song', songId }];
}

export function addDraft(list: readonly SetlistItem[], draft: ItemDraft, itemId: string): SetlistItem[] {
  return [...list, itemFromDraft(itemId, draft)];
}

/** Sets or clears (empty text) the cue note on one item. */
export function setCue(list: readonly SetlistItem[], itemId: string, cue: string): SetlistItem[] {
  const text = cue.trim().slice(0, 300);
  return list.map((item) => {
    if (item.id !== itemId) return item;
    if (text !== '') return { ...item, cue: text };
    const { cue: removed, ...rest } = item;
    void removed;
    return rest;
  });
}

/**
 * Changes an item. `draft` (when given and of the same kind) replaces its text; `background`
 * sets its own background, or null to go back to the song's or the default one.
 */
export function updateItem(
  list: readonly SetlistItem[],
  itemId: string,
  draft: ItemDraft | null,
  background: Background | null
): SetlistItem[] {
  return list.map((item) => {
    if (item.id !== itemId) return item;
    let next: SetlistItem = item;
    if (draft && draft.kind === item.kind) {
      const rebuilt = itemFromDraft(item.id, draft);
      next = { ...rebuilt, ...(item.cue !== undefined ? { cue: item.cue } : {}) };
    }
    if (background) return { ...next, background };
    const { background: removed, ...rest } = next;
    void removed;
    return rest as SetlistItem;
  });
}

/** Puts a copy of an item (with a new id) straight after it. */
export function duplicateItem(list: readonly SetlistItem[], itemId: string, newId: string): SetlistItem[] {
  const at = list.findIndex((item) => item.id === itemId);
  const original = list[at];
  if (!original) return [...list];
  const copy = [...list];
  copy.splice(at + 1, 0, { ...original, id: newId });
  return copy;
}

export function removeItem(list: readonly SetlistItem[], itemId: string): SetlistItem[] {
  return list.filter((item) => item.id !== itemId);
}

export function removeSong(list: readonly SetlistItem[], songId: string): SetlistItem[] {
  return list.filter((item) => !(item.kind === 'song' && item.songId === songId));
}

/** Moves an item to a new position (drag and drop). Out-of-range targets are clamped. */
export function moveTo(list: readonly SetlistItem[], itemId: string, toIndex: number): SetlistItem[] {
  const from = list.findIndex((item) => item.id === itemId);
  if (from < 0) return [...list];
  const copy = [...list];
  const [moved] = copy.splice(from, 1);
  if (!moved) return [...list];
  copy.splice(Math.min(Math.max(0, Math.round(toIndex)), copy.length), 0, moved);
  return copy;
}

/** Sets a custom slide order for a song item, or clears it (null) to restore the song's own order. */
export function setOrder(list: readonly SetlistItem[], itemId: string, order: readonly number[] | null, total?: number): SetlistItem[] {
  return list.map((item) => {
    if (item.id !== itemId) return item;
    if (order !== null) return { ...item, order, ...(total !== undefined ? { orderOf: total } : {}) };
    const { order: removed, orderOf: removedOf, ...rest } = item;
    void removed;
    void removedOf;
    return rest as SetlistItem;
  });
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
