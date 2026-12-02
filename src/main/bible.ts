import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { lookupPassage } from '../core/bible';
import type { BibleData, PassageResult } from '../core/bible';

/** Where the bundled World English Bible file lives, from the compiled main process folder. */
export const BIBLE_PATH = join(__dirname, '..', '..', '..', 'resources', 'bible', 'web.json');

let cache: BibleData | null = null;

function isBibleData(value: unknown): value is BibleData {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.name === 'string' && typeof v.abbreviation === 'string' && Array.isArray(v.books);
}

/** Reads the Bible file the first time it is needed, then keeps it in memory. */
export function loadBible(path: string = BIBLE_PATH): BibleData {
  if (cache && path === BIBLE_PATH) return cache;
  const parsed = JSON.parse(readFileSync(path, 'utf8')) as unknown;
  if (!isBibleData(parsed)) throw new Error('The Bible file is not in the expected format.');
  if (path === BIBLE_PATH) cache = parsed;
  return parsed;
}

/** Looks up a typed reference such as "Psalm 46:1-3". Never throws: problems come back as a message. */
export function findPassage(reference: string, path: string = BIBLE_PATH): PassageResult {
  try {
    return lookupPassage(loadBible(path), reference);
  } catch (error) {
    console.error('Bible lookup failed', error);
    return { ok: false, error: 'The Bible text could not be loaded.' };
  }
}
