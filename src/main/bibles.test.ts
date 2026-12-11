import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BIBLE_TRANSLATIONS, isTranslationId } from '../core/bible';
import { biblePath, findPassage, loadBible } from './bible';
import { AppModel } from './model';
import type { Persistence, StoredData } from './persistence';

// These read the real bundled Bibles (all public domain) from resources/bible.
const DIR = join(__dirname, '..', '..', 'resources', 'bible');
const pathOf = (id: unknown): string => biblePath(id, DIR);
describe('the bundled translations', () => {
  it.each(BIBLE_TRANSLATIONS.map((t) => [t.id, t.abbreviation] as const))('%s has all 66 books, clean text and the right label', (id, abbreviation) => {
    const data = loadBible(pathOf(id));
    expect(data.abbreviation).toBe(abbreviation);
    expect(data.books).toHaveLength(66);
    let verses = 0;
    for (const book of data.books) {
      for (const chapter of book.chapters) {
        for (const verse of chapter) {
          if (verse === '') continue;
          verses++;
          expect(verse, `${id} ${book.id}: ${verse.slice(0, 40)}`).not.toMatch(/\\[a-z]|strong=|\||¶/);
        }
      }
    }
    expect(verses).toBeGreaterThan(31000);
    expect(verses).toBeLessThanOrEqual(31102);
  });

  it('gives each translation its own words for the same verse', () => {
    const text = (id: string): string => {
      const r = findPassage('John 3:16', pathOf(id));
      return r.ok ? (r.verses[0]?.text ?? '') : r.error;
    };
    expect(text('kjv')).toMatch(/^For God so loved the world, that he gave his only begotten Son/);
    expect(text('asv')).toMatch(/only begotten Son/);
    expect(text('bsb')).toMatch(/one and only Son/);
    expect(text('web')).toMatch(/only born Son/);
    const psalm = findPassage('Psalm 23:1', pathOf('asv'));
    expect(psalm.ok && psalm.verses[0]?.text).toMatch(/^Jehovah is my shepherd/);
    const british = findPassage('Matthew 6:33', pathOf('webbe'));
    expect(british.ok && british.translation).toBe('WEBBE');
  });

  it('falls back to the World English Bible for an unknown name, so nothing outside the folder is read', () => {
    expect(biblePath('../../secret')).toBe(biblePath('web'));
    expect(biblePath(undefined)).toBe(biblePath('web'));
    expect(isTranslationId('kjv')).toBe(true);
    expect(isTranslationId('niv')).toBe(false);
  });
});

class MemoryPersistence implements Persistence {
  data: StoredData | null = null;
  load(): StoredData | null {
    return this.data;
  }
  save(data: StoredData): void {
    this.data = data;
  }
}

describe('AppModel: the chosen translation', () => {
  it('starts with the WEB, remembers a choice between runs, and ignores unknown names', () => {
    const store = new MemoryPersistence();
    const make = (): AppModel => new AppModel(store, { newId: () => 'x', newToken: () => 'token-token-token', now: () => new Date(2026, 11, 6) }, () => undefined);
    const model = make();
    expect(model.appSettings().bibleTranslation).toBe('web');
    model.dispatch({ type: 'settings/bible', translation: 'kjv' });
    model.dispatch({ type: 'settings/bible', translation: 'niv' as never });
    expect(model.appSettings().bibleTranslation).toBe('kjv');
    model.flush();
    expect(make().appSettings().bibleTranslation).toBe('kjv');
  });
});
