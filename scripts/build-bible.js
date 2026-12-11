// Converts a public-domain Bible (USFM files from ebible.org) into one compact JSON file.
// Usage:  node scripts/build-bible.js <folder with the *.usfm files> <output.json> [name] [abbreviation] [licence] [source]
// With no name, it builds the World English Bible as before.
// Only the 66 books of the usual canon are kept. Notes, Strong's numbers and headings are removed.
const fs = require('node:fs');
const path = require('node:path');

const CANON = [
  'GEN', 'EXO', 'LEV', 'NUM', 'DEU', 'JOS', 'JDG', 'RUT', '1SA', '2SA', '1KI', '2KI', '1CH', '2CH', 'EZR', 'NEH', 'EST', 'JOB',
  'PSA', 'PRO', 'ECC', 'SNG', 'ISA', 'JER', 'LAM', 'EZK', 'DAN', 'HOS', 'JOL', 'AMO', 'OBA', 'JON', 'MIC', 'NAM', 'HAB', 'ZEP',
  'HAG', 'ZEC', 'MAL', 'MAT', 'MRK', 'LUK', 'JHN', 'ACT', 'ROM', '1CO', '2CO', 'GAL', 'EPH', 'PHP', 'COL', '1TH', '2TH', '1TI',
  '2TI', 'TIT', 'PHM', 'HEB', 'JAS', '1PE', '2PE', '1JN', '2JN', '3JN', 'JUD', 'REV'
];

/** Lines that begin a paragraph or poetry line: their text continues the current verse. */
const TEXT_MARKERS = /^\\(p|m|mi|nb|b|q\d?|qm\d?|qr|qc|li\d?|pi\d?|ph\d?|pm|pmo|pmc|pmr|cls)(\s|$)/;

function clean(text) {
  return text
    .replace(/\\f\s.*?\\f\*/gs, '') // footnotes
    .replace(/\\x\s.*?\\x\*/gs, '') // cross references
    .replace(/\\\+?w\s+([^|\\]*?)\|[^\\]*?\\\+?w\*/g, '$1') // words with Strong's numbers
    .replace(/\\\+?[a-z]+\d*\*?/gi, '') // any other inline marker, keeping the words inside
    .replace(/¶\s*/g, '') // paragraph marks (the KJV has them)
    .replace(/\[(Selah)\]?/g, '$1') // the ASV prints an unclosed "[Selah"
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .trim();
}

function parseBook(usfm) {
  const chapters = [];
  let chapter = null; // array of verse strings, index = verse number - 1
  let verse = 0;
  const append = (text) => {
    if (!chapter || verse < 1) return;
    const t = clean(text);
    if (t === '') return;
    chapter[verse - 1] = chapter[verse - 1] ? `${chapter[verse - 1]} ${t}` : t;
  };
  // Join footnotes that run over several lines before looking at lines one by one.
  const joined = usfm.replace(/\\f\s[^]*?\\f\*/g, (m) => m.replace(/\s*\n\s*/g, ' '));
  for (const raw of joined.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === '') continue;
    let m = /^\\c\s+(\d+)/.exec(line);
    if (m) {
      chapter = [];
      chapters[Number(m[1]) - 1] = chapter;
      verse = 0;
      continue;
    }
    m = /^\\v\s+(\d+)(?:[-,]\d+)?\s*(.*)$/.exec(line);
    if (m) {
      verse = Number(m[1]);
      if (chapter && !chapter[verse - 1]) chapter[verse - 1] = '';
      append(m[2]);
      continue;
    }
    if (TEXT_MARKERS.test(line)) {
      append(line.replace(TEXT_MARKERS, ''));
      continue;
    }
    // Verses can also start part-way along a line of poetry.
    if (/^\\\+?[a-z]/.test(line) === false && verse > 0) append(line);
  }
  // Fill any gaps so every chapter is a plain list of strings.
  return chapters.map((c) => Array.from(c ?? [], (v) => v ?? ''));
}

const [dir, out, name, abbreviation, licence, source] = process.argv.slice(2);
if (!dir || !out) throw new Error('Usage: node scripts/build-bible.js <usfm folder> <output.json>');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.usfm'));
const books = [];
for (const id of CANON) {
  // ebible names each book like 02-GENeng-web.usfm or 41-MATengbsb.usfm.
  const file = files.find((f) => f.startsWith(`${f.split('-')[0]}-${id}`) && /^\d{2,3}-/.test(f));
  if (!file) throw new Error(`Missing book ${id}`);
  const chapters = parseBook(fs.readFileSync(path.join(dir, file), 'utf8'));
  if (chapters.length === 0) throw new Error(`No chapters found in ${id}`);
  books.push({ id, chapters });
}
const data = {
  name: name || 'World English Bible',
  abbreviation: abbreviation || 'WEB',
  licence: licence || 'Public domain. The World English Bible is not copyrighted; the name "World English Bible" is reserved for faithful copies.',
  source: source || 'https://ebible.org (eng-web USFM, Classic edition using "Yahweh")',
  books
};
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(data), 'utf8');
const verses = books.reduce((n, b) => n + b.chapters.reduce((m, c) => m + c.filter((v) => v !== '').length, 0), 0);
console.log(`Wrote ${out}: ${books.length} books, ${verses} verses, ${(fs.statSync(out).size / 1048576).toFixed(1)} MB`);
