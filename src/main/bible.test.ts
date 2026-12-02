import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BOOK_NAMES, passageText } from '../core/bible';
import { findPassage, loadBible } from './bible';

// These tests read the real bundled World English Bible (public domain) from resources/bible/web.json.
const FILE = join(__dirname, '..', '..', 'resources', 'bible', 'web.json');

describe('bundled World English Bible', () => {
  const data = loadBible(FILE);

  it('has the 66 books with the usual number of chapters', () => {
    expect(data.books).toHaveLength(66);
    expect(data.abbreviation).toBe('WEB');
    expect(data.licence).toMatch(/Public domain/);
    const chapters = (id: string): number => data.books.find((b) => b.id === id)?.chapters.length ?? 0;
    expect(chapters('GEN')).toBe(50);
    expect(chapters('PSA')).toBe(150);
    expect(chapters('MAT')).toBe(28);
    expect(chapters('REV')).toBe(22);
    expect(chapters('JUD')).toBe(1);
    expect(BOOK_NAMES).toHaveLength(data.books.length);
  });

  it('has almost every verse, with no stray markup', () => {
    let total = 0;
    for (const book of data.books) {
      for (const chapter of book.chapters) {
        for (const verse of chapter) {
          if (verse === '') continue;
          total++;
          expect(verse, `${book.id}: ${verse.slice(0, 40)}`).not.toMatch(/\\[a-z]|strong=|\|/);
        }
      }
    }
    expect(total).toBeGreaterThan(31000);
    expect(total).toBeLessThanOrEqual(31102);
  });

  it('finds well-known passages with their correct text', () => {
    const john = findPassage('John 3:16', FILE);
    expect(john.ok && john.verses[0]?.text).toBe(
      'For God so loved the world, that he gave his only born Son, that whoever believes in him should not perish, but have eternal life.'
    );
    expect(john.ok && john.label).toBe('John 3:16');

    const psalm = findPassage('Psalm 46:1-3, 10-11', FILE);
    expect(psalm.ok && psalm.verses.map((v) => v.number)).toEqual([1, 2, 3, 10, 11]);
    expect(psalm.ok && psalm.verses[0]?.text).toBe('God is our refuge and strength, a very present help in trouble.');
    expect(psalm.ok && psalm.label).toBe('Psalm 46:1-3, 10-11');

    const whole = findPassage('Psalm 119', FILE);
    expect(whole.ok && whole.verses).toHaveLength(176);
    const jude = findPassage('Jude 3', FILE);
    expect(jude.ok && jude.verses[0]?.number).toBe(3);
    const cor = findPassage('1 Cor 13:4-7', FILE);
    expect(cor.ok && passageText(cor.verses, false)).toMatch(/^Love is patient/);
  });

  it('gives a clear message for things that are not there, and never throws', () => {
    expect(findPassage('John 99:1', FILE)).toMatchObject({ ok: false });
    expect(findPassage('Nonsense 1:1', FILE)).toMatchObject({ ok: false });
    expect(findPassage('John 3:16', join(__dirname, 'does-not-exist.json'))).toMatchObject({
      ok: false,
      error: 'The Bible text could not be loaded.'
    });
  });
});
