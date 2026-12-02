/**
 * Song licence details: the credit line, the log of songs shown, and the licence report.
 * Pure code. The writer, CCLI number and copyright live in the song's own ChordPro directives
 * ({author}, {ccli}, {copyright}), so they travel with the song when it is imported or exported.
 */

export interface SongInfo {
  readonly author: string | null;
  readonly ccli: string | null;
  readonly copyright: string | null;
}

/** One song shown on one day. Kept with a copy of its details, so deleting or editing the song later loses nothing. */
export interface UsageEntry {
  readonly day: string;
  readonly songId: string;
  readonly title: string;
  readonly writer: string | null;
  readonly ccli: string | null;
  readonly copyright: string | null;
}

export const MAX_USAGE = 5000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

function text(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const t = Array.from(value, (c) => (c.charCodeAt(0) < 32 ? ' ' : c)).join('').trim().slice(0, max);
  return t === '' ? null : t;
}

/** Reads the saved log defensively: anything odd is dropped. */
export function parseUsage(raw: unknown): UsageEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: UsageEntry[] = [];
  for (const item of raw.slice(-MAX_USAGE)) {
    if (typeof item !== 'object' || item === null) continue;
    const r = item as Record<string, unknown>;
    const day = typeof r['day'] === 'string' && DAY.test(r['day']) ? r['day'] : null;
    const songId = text(r['songId'], 80);
    const title = text(r['title'], 120);
    if (!day || !songId || !title) continue;
    out.push({ day, songId, title, writer: text(r['writer'], 200), ccli: text(r['ccli'], 20), copyright: text(r['copyright'], 200) });
  }
  return out;
}

/** Adds a song shown today. A song is logged once a day however often it is shown. Returns the same list when nothing is new. */
export function addUsage(list: readonly UsageEntry[], entry: UsageEntry): readonly UsageEntry[] {
  if (list.some((e) => e.day === entry.day && e.songId === entry.songId)) return list;
  const next = [...list, entry];
  return next.length > MAX_USAGE ? next.slice(next.length - MAX_USAGE) : next;
}

export interface ReportRow {
  readonly title: string;
  readonly writer: string | null;
  readonly ccli: string | null;
  readonly copyright: string | null;
  /** Days in the period on which the song was shown. */
  readonly days: number;
  readonly lastShown: string;
}

export function isDay(value: string): boolean {
  if (!DAY.test(value)) return false;
  const d = new Date(`${value}T12:00:00`);
  return !Number.isNaN(d.getTime());
}

/** Songs shown between two days (inclusive), one row per song. Songs with the same CCLI number count as one. */
export function buildReport(usage: readonly UsageEntry[], from: string, to: string): ReportRow[] {
  const rows = new Map<string, { entry: UsageEntry; days: Set<string>; last: string }>();
  for (const e of usage) {
    if (e.day < from || e.day > to) continue;
    const key = e.ccli ? `ccli:${e.ccli.replace(/\D/g, '') || e.ccli}` : `title:${e.title.toLowerCase()}`;
    const row = rows.get(key);
    if (!row) rows.set(key, { entry: e, days: new Set([e.day]), last: e.day });
    else {
      row.days.add(e.day);
      if (e.day >= row.last) {
        row.last = e.day;
        row.entry = e;
      }
    }
  }
  return [...rows.values()]
    .map((r) => ({ title: r.entry.title, writer: r.entry.writer, ccli: r.entry.ccli, copyright: r.entry.copyright, days: r.days.size, lastShown: r.last }))
    .sort((a, b) => a.title.localeCompare(b.title, 'en-GB'));
}

const HEAD = ['Song', 'Writer', 'CCLI song number', 'Copyright', 'Days shown', 'Last shown'];

function cells(r: ReportRow): string[] {
  return [r.title, r.writer ?? '', r.ccli ?? '', r.copyright ?? '', String(r.days), r.lastShown];
}

/** A spreadsheet cell. A leading = + - or @ is defused so a song title can never run as a formula. */
function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function reportToCsv(rows: readonly ReportRow[]): string {
  return [HEAD, ...rows.map(cells)].map((line) => line.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/** Tab-separated, for pasting straight into a spreadsheet or a form. */
export function reportToText(rows: readonly ReportRow[]): string {
  const clean = (v: string): string => v.replace(/[\t\r\n]+/g, ' ');
  return [HEAD, ...rows.map(cells)].map((line) => line.map(clean).join('\t')).join('\n');
}

/** The small credit shown on the first slide of a song, or null when there is nothing to credit. */
export function creditLine(info: SongInfo): string | null {
  const parts: string[] = [];
  if (info.author) parts.push(info.author);
  if (info.copyright) parts.push(info.copyright);
  if (info.ccli) parts.push(`CCLI Song #${info.ccli}`);
  return parts.length > 0 ? parts.join(' · ') : null;
}

const INFO_DIRECTIVES = new Set(['author', 'artist', 'composer', 'lyricist', 'ccli', 'ccli_number', 'ccli_song', 'copyright']);
const DIRECTIVE = /^\{\s*([A-Za-z_]+)\s*(?::\s*(.*?))?\s*\}$/;

/**
 * Sets the writer, CCLI number and copyright in a song's text. Old lines for these are replaced and the new ones go
 * at the top. A song with nothing to say and none before is left exactly as it was.
 */
export function withSongInfo(source: string, info: SongInfo): string {
  const lines = source.split(/\r?\n/);
  const kept = lines.filter((l) => {
    const m = DIRECTIVE.exec(l.trim());
    return !(m && INFO_DIRECTIVES.has((m[1] ?? '').toLowerCase()));
  });
  const clean = (v: string | null): string | null => (v === null ? null : v.replace(/[{}\r\n]+/g, ' ').trim() || null);
  const head: string[] = [];
  const author = clean(info.author);
  const ccli = clean(info.ccli);
  const copyright = clean(info.copyright);
  if (author) head.push(`{author: ${author}}`);
  if (copyright) head.push(`{copyright: ${copyright}}`);
  if (ccli) head.push(`{ccli: ${ccli}}`);
  if (head.length === 0 && kept.length === lines.length) return source;
  return [...head, ...kept].join('\n');
}
