import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isTranslationId, lookupPassage } from '../core/bible';
import type { BibleData, PassageResult, TranslationId } from '../core/bible';

/** Where the bundled Bible files live, from the compiled main process folder. */
export const BIBLE_DIR = join(__dirname, '..', '..', '..', 'resources', 'bible');
export const BIBLE_PATH = join(BIBLE_DIR, 'web.json');

/** Each Bible is read the first time it is needed, then kept in memory. */
const cache = new Map<string, BibleData>();

function isBibleData(value: unknown): value is BibleData {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.name === 'string' && typeof v.abbreviation === 'string' && Array.isArray(v.books);
}

/** Reads the Bible file the first time it is needed, then keeps it in memory. */
export function loadBible(path: string = BIBLE_PATH): BibleData {
  const known = cache.get(path);
  if (known) return known;
  const parsed = JSON.parse(readFileSync(path, 'utf8')) as unknown;
  if (!isBibleData(parsed)) throw new Error('The Bible file is not in the expected format.');
  cache.set(path, parsed);
  return parsed;
}

/** The file of a bundled translation. An unknown name falls back to the World English Bible. */
export function biblePath(translation: unknown, dir: string = BIBLE_DIR): string {
  const id: TranslationId = isTranslationId(translation) ? translation : 'web';
  return join(dir, `${id}.json`);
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
