import { describe, expect, it } from 'vitest';
import { BOOK_NAMES, lookupPassage, parseReference, passageText } from './bible';
import type { BibleData } from './bible';

// A tiny invented Bible, only to test the mechanics (the real text is checked in src/main/bible.test.ts).
const verse = (book: string, c: number, v: number): string => (book === 'PSA' && c === 2 && v === 2 ? '' : `${book} ${c}:${v} text`);
const chapter = (book: string, c: number, count: number): string[] => Array.from({ length: count }, (_, i) => verse(book, c, i + 1));
const DATA: BibleData = {
  name: 'Test Bible',
  abbreviation: 'TST',
  licence: 'invented',
  books: [
    { id: 'GEN', chapters: [chapter('GEN', 1, 31), chapter('GEN', 2, 25), chapter('GEN', 3, 24)] },
    { id: 'PSA', chapters: [chapter('PSA', 1, 6), chapter('PSA', 2, 4), chapter('PSA', 3, 8)] },
    { id: 'JUD', chapters: [chapter('JUD', 1, 25)] },
    { id: '1JN', chapters: [chapter('1JN', 1, 10), chapter('1JN', 2, 29)] },
    { id: 'JHN', chapters: [chapter('JHN', 1, 51), chapter('JHN', 2, 25), chapter('JHN', 3, 36)] }
  ]
};

const ok = (text: string) => {
  const r = lookupPassage(DATA, text);
  if (!r.ok) throw new Error(r.error);
  return r;
};

describe('book names', () => {
  it('has all 66 books', () => {
    expect(BOOK_NAMES).toHaveLength(66);
  });
  it('understands names, abbreviations, numbered books and spelling variants', () => {
    for (const [input, book] of [
      ['John 3:16', 'John'],
      ['jn 3:16', 'John'],
      ['Jn. 3:16', 'John'],
      ['1 John 2:1', '1 John'],
      ['I John 2:1', '1 John'],
      ['1st John 2:1', '1 John'],
      ['First John 2:1', '1 John'],
      ['1jn 2:1', '1 John'],
      ['Ps 2:1', 'Psalm'],
      ['Psalms 2:1', 'Psalm'],
      ['psalm 2:1', 'Psalm'],
      ['Gen 1:1', 'Genesis']
    ] as const) {
      const r = parseReference(input);
      expect(r.ok, input).toBe(true);
      if (r.ok) expect(r.reference.bookName, input).toBe(book);
    }
  });
});

describe('parseReference errors', () => {
  it('explains what is wrong', () => {
    expect(parseReference('')).toMatchObject({ ok: false });
    expect(parseReference('Nobook 3:16')).toMatchObject({ ok: false, error: expect.stringContaining('Book not found') });
    expect(parseReference('John')).toMatchObject({ ok: false, error: expect.stringContaining('Add a chapter') });
    expect(parseReference('John 3:5-2')).toMatchObject({ ok: false });
    expect(parseReference('!!!')).toMatchObject({ ok: false });
  });
});

describe('lookupPassage', () => {
  it('finds a verse, a span, a list and a whole chapter', () => {
    expect(ok('John 3:16').verses.map((v) => v.number)).toEqual([16]);
    expect(ok('John 3:16').label).toBe('John 3:16');
    expect(ok('John 3:16-18').verses.map((v) => v.number)).toEqual([16, 17, 18]);
    expect(ok('Genesis 1').verses).toHaveLength(31);
    expect(ok('Genesis 1').label).toBe('Genesis 1');
    const list = ok('Genesis 1:1-3, 10-11');
    expect(list.verses.map((v) => v.number)).toEqual([1, 2, 3, 10, 11]);
    expect(list.label).toBe('Genesis 1:1-3, 10-11');
    expect(list.translation).toBe('TST');
  });
  it('reads a verse list after a semicolon and across chapters', () => {
    const r = ok('Genesis 1:1-2; 10');
    expect(r.verses.map((v) => v.number)).toEqual([1, 2, 10]);
    expect(r.label).toBe('Genesis 1:1-2, 10');
    const cross = ok('Genesis 1:30-2:2');
    expect(cross.verses.map((v) => `${v.chapter}:${v.number}`)).toEqual(['1:30', '1:31', '2:1', '2:2']);
    expect(cross.label).toBe('Genesis 1:30-2:2');
    expect(ok('Genesis 1:1; 2:3').verses.map((v) => `${v.chapter}:${v.number}`)).toEqual(['1:1', '2:3']);
    expect(ok('Genesis 1-2').verses).toHaveLength(56);
  });
  it('uses the single chapter of a one-chapter book', () => {
    const r = ok('Jude 5-7');
    expect(r.verses.map((v) => `${v.chapter}:${v.number}`)).toEqual(['1:5', '1:6', '1:7']);
    expect(ok('Jude 1:3').verses[0]?.text).toBe('JUD 1:3 text');
  });
  it('skips verses the translation leaves out, and clamps a span that runs past the end', () => {
    expect(ok('Psalm 2').verses.map((v) => v.number)).toEqual([1, 3, 4]);
    expect(ok('Psalm 3:6-20').verses.map((v) => v.number)).toEqual([6, 7, 8]);
  });
  it('reports chapters and verses that do not exist', () => {
    expect(lookupPassage(DATA, 'John 9:1')).toMatchObject({ ok: false, error: expect.stringContaining('does not exist') });
    expect(lookupPassage(DATA, 'John 1:99')).toMatchObject({ ok: false, error: expect.stringContaining('verse 99') });
    expect(lookupPassage(DATA, 'Obadiah 1')).toMatchObject({ ok: false, error: expect.stringContaining('not in this translation') });
  });
  it('builds reading text with or without verse numbers', () => {
    const r = ok('John 3:16-17');
    expect(passageText(r.verses, false)).toBe('JHN 3:16 text JHN 3:17 text');
    expect(passageText(r.verses, true)).toBe('16 JHN 3:16 text 17 JHN 3:17 text');
  });
});
