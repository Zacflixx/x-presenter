// Song file importers, in plain TypeScript with no libraries: OpenLP / OpenLyrics (.xml) and FreeShow (.show).
// Each one turns a file into plain lyrics text with headings, which the normal song parser then reads.

export interface ImportedSong {
  readonly title: string;
  readonly source: string;
}

const KIND_NAMES: Record<string, string> = {
  v: 'Verse',
  verse: 'Verse',
  c: 'Chorus',
  chorus: 'Chorus',
  refrain: 'Chorus',
  p: 'Pre-chorus',
  prechorus: 'Pre-chorus',
  pre_chorus: 'Pre-chorus',
  'pre-chorus': 'Pre-chorus',
  b: 'Bridge',
  bridge: 'Bridge',
  t: 'Tag',
  tag: 'Tag',
  i: 'Intro',
  intro: 'Intro',
  e: 'Outro',
  outro: 'Outro',
  ending: 'Outro'
};

/** "v1" or "verse" or "pre_chorus2" becomes "Verse 1", "Verse", "Pre-chorus 2". */
function headingFor(raw: string): string {
  const text = raw.trim();
  const m = /^([A-Za-z_-]+?)\s*(\d+)[a-z]?$/.exec(text) ?? /^([A-Za-z_-]+)$/.exec(text);
  const word = (m?.[1] ?? text).toLowerCase();
  const name = KIND_NAMES[word];
  if (!name) return text.slice(0, 30);
  return m?.[2] ? `${name} ${m[2]}` : name;
}

/** Drops a byte order mark, which some programs put at the start of a file. */
function withoutBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function decodeEntities(text: string): string {
  return text
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function stripCdata(text: string): string {
  return text.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_m, inner: string) =>
    inner.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  );
}

// ---------- OpenLyrics (OpenLP) ----------

/** Text of the first element with this tag name, without nested markup, or null. */
function firstTag(xml: string, tag: string): string | null {
  const m = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i').exec(xml);
  return m?.[1] === undefined ? null : decodeEntities(m[1].replace(/<[^>]+>/g, '').trim());
}

/** Turns the inside of an OpenLyrics <lines> element into text: <br/> becomes a new line, other tags are dropped. */
function openLyricsLines(inner: string): string[] {
  return decodeEntities(
    inner
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<chord\b[^>]*\/>/gi, '')
      .replace(/<\/lines>\s*<lines>/gi, '\n')
      .replace(/<[^>]+>/g, '')
  )
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l !== '');
}

/**
 * Reads an OpenLyrics song (what OpenLP exports). Verses keep their names, and the verse order
 * is followed so repeated choruses come out in place. Returns null if it is not OpenLyrics.
 */
export function parseOpenLyrics(xmlText: string): ImportedSong | null {
  const xml = stripCdata(withoutBom(xmlText));
  if (!/<song\b/i.test(xml) || !/<lyrics\b/i.test(xml)) return null;

  const titles = /<titles\b[^>]*>([\s\S]*?)<\/titles>/i.exec(xml);
  const title = (titles?.[1] ? firstTag(titles[1], 'title') : null) ?? firstTag(xml, 'title') ?? '';

  const verses = new Map<string, string[]>();
  const defaultOrder: string[] = [];
  for (const m of xml.matchAll(/<verse\b([^>]*)>([\s\S]*?)<\/verse>/gi)) {
    const name = /name\s*=\s*["']([^"']+)["']/i.exec(m[1] ?? '')?.[1];
    const lines = openLyricsLines(m[2] ?? '');
    if (!name || lines.length === 0) continue;
    verses.set(name, lines);
    defaultOrder.push(name);
  }
  if (verses.size === 0) return null;

  const orderText = firstTag(xml, 'verseOrder');
  const order = orderText ? orderText.split(/\s+/).filter((n) => verses.has(n)) : [];
  const sequence = order.length > 0 ? order : defaultOrder;

  const blocks = sequence.map((name) => `${headingFor(name)}\n${(verses.get(name) ?? []).join('\n')}`);
  return { title, source: blocks.join('\n\n') };
}

// ---------- FreeShow (.show) ----------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The text of one FreeShow slide: its text boxes, each made of lines made of text runs. */
function freeShowSlideText(slide: Record<string, unknown>): string[] {
  const lines: string[] = [];
  const items = Array.isArray(slide.items) ? (slide.items as unknown[]) : [];
  for (const item of items) {
    if (!isRecord(item) || !Array.isArray(item.lines)) continue;
    for (const line of item.lines as unknown[]) {
      if (!isRecord(line) || !Array.isArray(line.text)) continue;
      const text = (line.text as unknown[])
        .map((run) => (isRecord(run) && typeof run.value === 'string' ? run.value : ''))
        .join('')
        .replace(/\s+/g, ' ')
        .trim();
      if (text !== '') lines.push(text);
    }
  }
  return lines;
}

/**
 * Reads a FreeShow show file. The file is JSON: either the show object itself or a pair [id, show].
 * Slides follow the active layout if there is one. Slides with the same group in a row are kept as
 * separate blocks under one heading. Returns null if it does not look like a FreeShow show.
 */
export function parseFreeShow(jsonText: string): ImportedSong | null {
  let data: unknown;
  try {
    data = JSON.parse(withoutBom(jsonText)) as unknown;
  } catch {
    return null;
  }
  const show = Array.isArray(data) ? (data as unknown[]).find((x) => isRecord(x) && isRecord(x.slides)) : data;
  if (!isRecord(show) || !isRecord(show.slides)) return null;

  const slides = show.slides;
  let ids = Object.keys(slides);
  const layouts = show.layouts;
  if (isRecord(layouts)) {
    const wanted = typeof show.settings === 'object' && isRecord(show.settings) && typeof show.settings.activeLayout === 'string' ? show.settings.activeLayout : undefined;
    const layout = (wanted ? layouts[wanted] : undefined) ?? Object.values(layouts)[0];
    if (isRecord(layout) && Array.isArray(layout.slides)) {
      const ordered = (layout.slides as unknown[])
        .map((s) => (isRecord(s) && typeof s.id === 'string' ? s.id : null))
        .filter((id): id is string => id !== null && isRecord(slides[id]));
      if (ordered.length > 0) ids = ordered;
    }
  }

  const blocks: string[] = [];
  let lastGroup = '';
  for (const id of ids) {
    const slide = slides[id];
    if (!isRecord(slide)) continue;
    const text = freeShowSlideText(slide);
    if (text.length === 0) continue;
    const group = typeof slide.group === 'string' && slide.group.trim() !== '' ? slide.group.trim() : '';
    // A bare "Verse" gets no heading, so the song parser numbers the verses (Verse 1, Verse 2, ...).
    const name = group === '' ? '' : headingFor(group);
    const heading = name !== '' && name !== 'Verse' && group !== lastGroup ? `${name}\n` : '';
    lastGroup = group;
    blocks.push(`${heading}${text.join('\n')}`);
  }
  if (blocks.length === 0) return null;
  const title = typeof show.name === 'string' ? show.name.trim() : '';
  return { title, source: blocks.join('\n\n') };
}

// ---------- entry point ----------

/** Works out what a song file is from its name and contents, and converts it. Plain text and ChordPro pass through. */
export function convertSongFile(fileName: string, text: string): ImportedSong | null {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.xml')) return parseOpenLyrics(text);
  if (lower.endsWith('.show')) return parseFreeShow(text);
  return { title: '', source: text };
}
