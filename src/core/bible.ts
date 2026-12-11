// Bible references and passages. Pure TypeScript: the text itself comes from a data file loaded elsewhere.

/** The Bibles bundled with the app. All are public domain (the KJV with a UK exception, see its note). */
export const BIBLE_TRANSLATIONS = [
  { id: 'web', name: 'World English Bible', abbreviation: 'WEB', note: 'Modern English. Public domain.' },
  { id: 'webbe', name: 'World English Bible, British Edition', abbreviation: 'WEBBE', note: 'Modern English with UK spelling. Public domain.' },
  { id: 'bsb', name: 'Berean Standard Bible', abbreviation: 'BSB', note: 'Modern English. Public domain since 2023.' },
  {
    id: 'kjv',
    name: 'King James Version',
    abbreviation: 'KJV',
    note: 'Public domain outside the UK. In the UK it is under Crown letters patent (Cambridge University Press, Oxford University Press and Collins hold the printing rights), so check their guidance for your use.'
  },
  { id: 'asv', name: 'American Standard Version (1901)', abbreviation: 'ASV', note: 'Classic English. Public domain.' }
] as const;

export type TranslationId = (typeof BIBLE_TRANSLATIONS)[number]['id'];

export function isTranslationId(value: unknown): value is TranslationId {
  return typeof value === 'string' && BIBLE_TRANSLATIONS.some((t) => t.id === value);
}

export interface BibleBook {
  readonly id: string;
  /** chapters[c - 1][v - 1] is the text of verse v in chapter c. Empty text means the translation leaves that verse out. */
  readonly chapters: readonly (readonly string[])[];
}

export interface BibleData {
  readonly name: string;
  readonly abbreviation: string;
  readonly licence: string;
  readonly books: readonly BibleBook[];
}

export interface PassageVerse {
  readonly chapter: number;
  readonly number: number;
  readonly text: string;
}

export type PassageResult =
  | {
      readonly ok: true;
      /** For example "Psalm 46:1-3, 10-11". */
      readonly label: string;
      readonly translation: string;
      readonly verses: readonly PassageVerse[];
    }
  | { readonly ok: false; readonly error: string };

interface BookInfo {
  readonly id: string;
  readonly name: string;
  readonly aliases: readonly string[];
}

const BOOKS: readonly BookInfo[] = [
  { id: 'GEN', name: 'Genesis', aliases: ['gen', 'ge', 'gn'] },
  { id: 'EXO', name: 'Exodus', aliases: ['exod', 'ex', 'exo'] },
  { id: 'LEV', name: 'Leviticus', aliases: ['lev', 'le', 'lv'] },
  { id: 'NUM', name: 'Numbers', aliases: ['num', 'nu', 'nm', 'nb'] },
  { id: 'DEU', name: 'Deuteronomy', aliases: ['deut', 'deu', 'dt'] },
  { id: 'JOS', name: 'Joshua', aliases: ['josh', 'jos'] },
  { id: 'JDG', name: 'Judges', aliases: ['judg', 'jdg', 'jg'] },
  { id: 'RUT', name: 'Ruth', aliases: ['rut', 'ru'] },
  { id: '1SA', name: '1 Samuel', aliases: ['1sam', '1sa', '1s'] },
  { id: '2SA', name: '2 Samuel', aliases: ['2sam', '2sa', '2s'] },
  { id: '1KI', name: '1 Kings', aliases: ['1kgs', '1ki', '1k'] },
  { id: '2KI', name: '2 Kings', aliases: ['2kgs', '2ki', '2k'] },
  { id: '1CH', name: '1 Chronicles', aliases: ['1chron', '1chr', '1ch'] },
  { id: '2CH', name: '2 Chronicles', aliases: ['2chron', '2chr', '2ch'] },
  { id: 'EZR', name: 'Ezra', aliases: ['ezr'] },
  { id: 'NEH', name: 'Nehemiah', aliases: ['neh', 'ne'] },
  { id: 'EST', name: 'Esther', aliases: ['esth', 'est', 'es'] },
  { id: 'JOB', name: 'Job', aliases: ['jb'] },
  { id: 'PSA', name: 'Psalms', aliases: ['psalm', 'ps', 'psa', 'pss'] },
  { id: 'PRO', name: 'Proverbs', aliases: ['prov', 'pro', 'pr', 'prv'] },
  { id: 'ECC', name: 'Ecclesiastes', aliases: ['eccl', 'eccles', 'ecc', 'ec', 'qoh'] },
  { id: 'SNG', name: 'Song of Solomon', aliases: ['songofsongs', 'song', 'sos', 'sng', 'canticles', 'songofsol'] },
  { id: 'ISA', name: 'Isaiah', aliases: ['isa', 'is'] },
  { id: 'JER', name: 'Jeremiah', aliases: ['jer', 'je'] },
  { id: 'LAM', name: 'Lamentations', aliases: ['lam', 'la'] },
  { id: 'EZK', name: 'Ezekiel', aliases: ['ezek', 'eze', 'ezk'] },
  { id: 'DAN', name: 'Daniel', aliases: ['dan', 'da', 'dn'] },
  { id: 'HOS', name: 'Hosea', aliases: ['hos', 'ho'] },
  { id: 'JOL', name: 'Joel', aliases: ['joe', 'jl'] },
  { id: 'AMO', name: 'Amos', aliases: ['am', 'amo'] },
  { id: 'OBA', name: 'Obadiah', aliases: ['obad', 'ob', 'oba'] },
  { id: 'JON', name: 'Jonah', aliases: ['jnh', 'jon'] },
  { id: 'MIC', name: 'Micah', aliases: ['mic', 'mi'] },
  { id: 'NAM', name: 'Nahum', aliases: ['nah', 'na', 'nam'] },
  { id: 'HAB', name: 'Habakkuk', aliases: ['hab'] },
  { id: 'ZEP', name: 'Zephaniah', aliases: ['zeph', 'zep', 'zp'] },
  { id: 'HAG', name: 'Haggai', aliases: ['hag', 'hg'] },
  { id: 'ZEC', name: 'Zechariah', aliases: ['zech', 'zec', 'zc'] },
  { id: 'MAL', name: 'Malachi', aliases: ['mal', 'ml'] },
  { id: 'MAT', name: 'Matthew', aliases: ['matt', 'mat', 'mt'] },
  { id: 'MRK', name: 'Mark', aliases: ['mrk', 'mar', 'mk'] },
  { id: 'LUK', name: 'Luke', aliases: ['luk', 'lk', 'lu'] },
  { id: 'JHN', name: 'John', aliases: ['joh', 'jhn', 'jn'] },
  { id: 'ACT', name: 'Acts', aliases: ['act', 'ac'] },
  { id: 'ROM', name: 'Romans', aliases: ['rom', 'ro', 'rm'] },
  { id: '1CO', name: '1 Corinthians', aliases: ['1cor', '1co'] },
  { id: '2CO', name: '2 Corinthians', aliases: ['2cor', '2co'] },
  { id: 'GAL', name: 'Galatians', aliases: ['gal', 'ga'] },
  { id: 'EPH', name: 'Ephesians', aliases: ['eph', 'ep'] },
  { id: 'PHP', name: 'Philippians', aliases: ['phil', 'php', 'pp'] },
  { id: 'COL', name: 'Colossians', aliases: ['col'] },
  { id: '1TH', name: '1 Thessalonians', aliases: ['1thess', '1thes', '1th'] },
  { id: '2TH', name: '2 Thessalonians', aliases: ['2thess', '2thes', '2th'] },
  { id: '1TI', name: '1 Timothy', aliases: ['1tim', '1ti'] },
  { id: '2TI', name: '2 Timothy', aliases: ['2tim', '2ti'] },
  { id: 'TIT', name: 'Titus', aliases: ['tit', 'ti'] },
  { id: 'PHM', name: 'Philemon', aliases: ['philem', 'phm', 'pm'] },
  { id: 'HEB', name: 'Hebrews', aliases: ['heb'] },
  { id: 'JAS', name: 'James', aliases: ['jas', 'jm'] },
  { id: '1PE', name: '1 Peter', aliases: ['1pet', '1pe', '1pt'] },
  { id: '2PE', name: '2 Peter', aliases: ['2pet', '2pe', '2pt'] },
  { id: '1JN', name: '1 John', aliases: ['1jn', '1jo', '1joh'] },
  { id: '2JN', name: '2 John', aliases: ['2jn', '2jo', '2joh'] },
  { id: '3JN', name: '3 John', aliases: ['3jn', '3jo', '3joh'] },
  { id: 'JUD', name: 'Jude', aliases: ['jud', 'jde'] },
  { id: 'REV', name: 'Revelation', aliases: ['rev', 're', 'rv', 'revelations', 'apocalypse'] }
];

export const BOOK_NAMES: readonly string[] = BOOKS.map((b) => b.name);

function squash(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]/g, '');
}

const BOOK_BY_KEY = new Map<string, BookInfo>();
for (const book of BOOKS) {
  BOOK_BY_KEY.set(squash(book.name), book);
  for (const alias of book.aliases) BOOK_BY_KEY.set(squash(alias), book);
}
BOOK_BY_KEY.set('psalms', BOOKS.find((b) => b.id === 'PSA') as BookInfo);

/** "I John", "1st John" and "First John" all become "1 John". */
function normaliseBookName(raw: string): string {
  return raw
    .trim()
    .replace(/\./g, '')
    .replace(/^(first|1st|i)\s+/i, '1 ')
    .replace(/^(second|2nd|ii)\s+/i, '2 ')
    .replace(/^(third|3rd|iii)\s+/i, '3 ');
}

function findBook(raw: string): BookInfo | null {
  return BOOK_BY_KEY.get(squash(normaliseBookName(raw))) ?? null;
}

/** A run of verses. `endVerse` of Infinity means "to the end of that chapter". */
interface Range {
  readonly startChapter: number;
  readonly startVerse: number;
  readonly endChapter: number;
  readonly endVerse: number;
}

export interface ParsedReference {
  readonly bookId: string;
  readonly bookName: string;
  readonly ranges: readonly Range[];
}

export type ParseResult = { readonly ok: true; readonly reference: ParsedReference } | { readonly ok: false; readonly error: string };

const ALL = Number.POSITIVE_INFINITY;

function toInt(s: string): number {
  return Number.parseInt(s, 10);
}

/** Splits a verse list such as "1-3,10" into ranges of one chapter. Returns null if it is not a valid list. */
function verseList(chapter: number, list: string): Range[] | null {
  const ranges: Range[] = [];
  for (const part of list.split(',')) {
    const p = part.trim();
    const single = /^(\d+)$/.exec(p);
    const span = /^(\d+)\s*[-–]\s*(\d+)$/.exec(p);
    if (single?.[1]) {
      const v = toInt(single[1]);
      ranges.push({ startChapter: chapter, startVerse: v, endChapter: chapter, endVerse: v });
    } else if (span?.[1] && span[2]) {
      const a = toInt(span[1]);
      const b = toInt(span[2]);
      if (b < a) return null;
      ranges.push({ startChapter: chapter, startVerse: a, endChapter: chapter, endVerse: b });
    } else {
      return null;
    }
  }
  return ranges.length > 0 ? ranges : null;
}

/**
 * Reads a reference such as "John 3:16", "Psalm 46:1-3, 10-11", "Genesis 1:1-2:3", "Psalm 23", "1 Cor 13",
 * or "Jude 5". `chapterCount` says how many chapters a book has, so a one-chapter book can be read as verses.
 */
export function parseReference(input: string, chapterCount: (bookId: string) => number = () => 2): ParseResult {
  const text = input.trim().replace(/\s+/g, ' ');
  if (text === '') return { ok: false, error: 'Type a reference, for example John 3:16.' };
  const m = /^((?:[1-3]|i{1,3}|1st|2nd|3rd|first|second|third)?\s*[A-Za-z][A-Za-z .]*?)\s*(\d[\d\s:,;\-–]*)?$/i.exec(text);
  if (!m?.[1]) return { ok: false, error: `"${input.trim()}" is not a reference X-Presenter can read. Try John 3:16.` };
  const book = findBook(m[1]);
  if (!book) return { ok: false, error: `Book not found: "${m[1].trim()}".` };
  const rest = (m[2] ?? '').trim();
  if (rest === '') return { ok: false, error: `Add a chapter, for example ${book.name} 1.` };

  const single = chapterCount(book.id) === 1;
  const ranges: Range[] = [];
  let current: number | null = single ? 1 : null;

  for (const raw of rest.split(';')) {
    const seg = raw.trim();
    if (seg === '') continue;
    let cross: RegExpExecArray | null;
    let withChapter: RegExpExecArray | null;
    let chapters: RegExpExecArray | null;
    if ((cross = /^(\d+):(\d+)\s*[-–]\s*(\d+):(\d+)$/.exec(seg)) && cross[1] && cross[2] && cross[3] && cross[4]) {
      const [c1, v1, c2, v2] = [toInt(cross[1]), toInt(cross[2]), toInt(cross[3]), toInt(cross[4])];
      if (c2 < c1 || (c2 === c1 && v2 < v1)) return { ok: false, error: `"${seg}" runs backwards.` };
      ranges.push({ startChapter: c1, startVerse: v1, endChapter: c2, endVerse: v2 });
      current = c2;
    } else if ((withChapter = /^(\d+):(.+)$/.exec(seg)) && withChapter[1] && withChapter[2]) {
      const chapter = toInt(withChapter[1]);
      const list = verseList(chapter, withChapter[2]);
      if (!list) return { ok: false, error: `"${seg}" is not a verse list I can read.` };
      ranges.push(...list);
      current = chapter;
    } else if ((chapters = /^(\d+)\s*[-–]\s*(\d+)$/.exec(seg)) && chapters[1] && chapters[2] && !single) {
      const [c1, c2] = [toInt(chapters[1]), toInt(chapters[2])];
      if (c2 < c1) return { ok: false, error: `"${seg}" runs backwards.` };
      ranges.push({ startChapter: c1, startVerse: 1, endChapter: c2, endVerse: ALL });
      current = c2;
    } else if (/^\d+$/.test(seg) && !single && !/,/.test(seg)) {
      // A bare number after a chapter has been given is a verse in that chapter ("46:1-3; 10"); otherwise a whole chapter.
      const n = toInt(seg);
      if (current !== null && ranges.length > 0 && ranges[ranges.length - 1]?.endVerse !== ALL) {
        ranges.push({ startChapter: current, startVerse: n, endChapter: current, endVerse: n });
      } else {
        ranges.push({ startChapter: n, startVerse: 1, endChapter: n, endVerse: ALL });
        current = n;
      }
    } else if (current !== null) {
      const list = verseList(current, seg);
      if (!list) return { ok: false, error: `"${seg}" is not a verse list I can read.` };
      ranges.push(...list);
    } else {
      return { ok: false, error: `"${seg}" is not a reference I can read. Try ${book.name} 1:1-3.` };
    }
  }
  if (ranges.length === 0) return { ok: false, error: 'Type a reference, for example John 3:16.' };
  return { ok: true, reference: { bookId: book.id, bookName: book.id === 'PSA' ? 'Psalm' : book.name, ranges } };
}

function labelOf(ref: ParsedReference, bookName: string): string {
  const parts: string[] = [];
  let current: { chapter: number; items: string[] } | null = null;
  const flush = (): void => {
    if (current) parts.push(`${current.chapter}:${current.items.join(', ')}`);
    current = null;
  };
  for (const r of ref.ranges) {
    const whole = r.startVerse === 1 && r.endVerse === ALL;
    if (whole) {
      flush();
      parts.push(r.startChapter === r.endChapter ? `${r.startChapter}` : `${r.startChapter}-${r.endChapter}`);
    } else if (r.startChapter !== r.endChapter) {
      flush();
      parts.push(`${r.startChapter}:${r.startVerse}-${r.endChapter}:${r.endVerse === ALL ? 'end' : r.endVerse}`);
    } else {
      const item = r.startVerse === r.endVerse ? `${r.startVerse}` : `${r.startVerse}-${r.endVerse === ALL ? 'end' : r.endVerse}`;
      if (current && current.chapter === r.startChapter) current.items.push(item);
      else {
        flush();
        current = { chapter: r.startChapter, items: [item] };
      }
    }
  }
  flush();
  return `${bookName} ${parts.join('; ')}`;
}
/** Finds the verses for a reference in a Bible. Verses the translation leaves out are skipped. */
export function lookupPassage(data: BibleData, input: string): PassageResult {
  const parsed = parseReference(input, (id) => data.books.find((b) => b.id === id)?.chapters.length ?? 2);
  if (!parsed.ok) return parsed;
  const ref = parsed.reference;
  const book = data.books.find((b) => b.id === ref.bookId);
  if (!book) return { ok: false, error: `${ref.bookName} is not in this translation.` };

  const verses: PassageVerse[] = [];
  for (const r of ref.ranges) {
    if (r.startChapter < 1 || r.startChapter > book.chapters.length) {
      return { ok: false, error: `${ref.bookName} has ${book.chapters.length} ${book.chapters.length === 1 ? 'chapter' : 'chapters'}, so chapter ${r.startChapter} does not exist.` };
    }
    for (let c = r.startChapter; c <= Math.min(r.endChapter, book.chapters.length); c++) {
      const chapter = book.chapters[c - 1] ?? [];
      const from = c === r.startChapter ? r.startVerse : 1;
      const to = c === r.endChapter ? Math.min(r.endVerse, chapter.length) : chapter.length;
      if (from > chapter.length) {
        return { ok: false, error: `${ref.bookName} ${c} has ${chapter.length} verses, so verse ${from} does not exist.` };
      }
      for (let v = from; v <= to; v++) {
        const text = chapter[v - 1] ?? '';
        if (text !== '') verses.push({ chapter: c, number: v, text });
      }
    }
  }
  if (verses.length === 0) return { ok: false, error: 'That passage is empty in this translation.' };
  return { ok: true, label: labelOf(ref, ref.bookName), translation: data.abbreviation, verses };
}

/** The passage as text for a Reading item. Verse numbers are optional. */
export function passageText(verses: readonly PassageVerse[], withNumbers: boolean): string {
  return verses.map((v) => (withNumbers ? `${v.number} ${v.text}` : v.text)).join(' ');
}
