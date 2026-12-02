/**
 * The Xalt bridge: turns a setlist feed from Xalt (the worship team planner) into a plan
 * for an X-Presenter service. Pure code: no network, no Electron.
 *
 * The feed is read-only JSON served from a private link (see docs/xalt-bridge.md).
 * Everything in it is untrusted text, so it is checked and trimmed before use.
 */
import { isIsoDate } from './services';
import type { ItemDraft } from './types';

export const XALT_FEED_VERSION = 1;
const MAX_SERVICES = 20;
const MAX_ENTRIES = 80;
const MAX_CHART = 65536;

export interface XaltSong {
  readonly title: string;
  readonly writer: string | null;
  /** The key the chart is written in (already moved to the key chosen for this service). */
  readonly key: string | null;
  readonly ccli: string | null;
  /** ChordPro text, or plain lyrics. */
  readonly chart: string;
}

export interface XaltEntry {
  readonly kind: 'song' | 'item' | 'header';
  readonly title: string;
  readonly notes: string | null;
  readonly durationMinutes: number | null;
  readonly song: XaltSong | null;
}

export interface XaltService {
  readonly id: string;
  readonly title: string;
  /** YYYY-MM-DD in the church's own time zone. */
  readonly date: string;
  readonly teamName: string;
  readonly entries: readonly XaltEntry[];
}

export interface XaltFeed {
  readonly generatedAt: string;
  readonly services: readonly XaltService[];
}

export type FeedResult = { readonly ok: true; readonly feed: XaltFeed } | { readonly ok: false; readonly message: string };

function stripNul(value: string): string {
  return value.split(String.fromCharCode(0)).join('');
}

function text(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const t = stripNul(value).trim();
  return t === '' ? null : t.slice(0, max);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseSong(value: unknown): XaltSong | null {
  if (!isRecord(value)) return null;
  const title = text(value['title'], 200);
  const chart = typeof value['chart'] === 'string' ? stripNul(value['chart']).slice(0, MAX_CHART) : '';
  if (!title || chart.trim() === '') return null;
  const key = text(value['key'], 4);
  return {
    title,
    writer: text(value['writer'], 200),
    key: key !== null && /^[A-G][#b]?m?$/.test(key) ? key : null,
    ccli: text(value['ccli'], 20),
    chart,
  };
}

/** Checks one song as sent by Xalt, or one that came back from the screens. Null if it is not usable. */
export function cleanXaltSong(value: unknown): XaltSong | null {
  return parseSong(value);
}

function parseEntry(value: unknown): XaltEntry | null {
  if (!isRecord(value)) return null;
  const kind = value['kind'];
  if (kind !== 'song' && kind !== 'item' && kind !== 'header') return null;
  const song = kind === 'song' ? parseSong(value['song']) : null;
  if (kind === 'song' && !song) return null;
  const title = text(value['title'], 200) ?? song?.title ?? null;
  if (!title) return null;
  const minutes = value['durationMinutes'];
  return {
    kind,
    title,
    notes: text(value['notes'], 500),
    durationMinutes: typeof minutes === 'number' && Number.isFinite(minutes) && minutes > 0 && minutes < 600 ? Math.round(minutes) : null,
    song,
  };
}

function parseService(value: unknown): XaltService | null {
  if (!isRecord(value)) return null;
  const id = text(value['id'], 80);
  const title = text(value['title'], 120);
  const date = text(value['date'], 10);
  if (!id || !title || !date || !isIsoDate(date)) return null;
  const entries = Array.isArray(value['entries']) ? value['entries'].slice(0, MAX_ENTRIES).map(parseEntry).filter((e): e is XaltEntry => e !== null) : [];
  return { id, title, date, teamName: text(value['teamName'], 120) ?? '', entries };
}

/** Checks a feed from Xalt. Anything unreadable is dropped; a feed with the wrong version is refused. */
export function parseFeed(value: unknown): FeedResult {
  if (!isRecord(value)) return { ok: false, message: 'Xalt sent something this app cannot read.' };
  if (value['version'] !== XALT_FEED_VERSION) {
    return { ok: false, message: 'This link is from a newer or older version of Xalt. Update X-Presenter, or make a new link in Xalt.' };
  }
  const list = Array.isArray(value['services']) ? value['services'] : [];
  const services = list.slice(0, MAX_SERVICES).map(parseService).filter((s): s is XaltService => s !== null);
  return { ok: true, feed: { generatedAt: text(value['generatedAt'], 40) ?? '', services } };
}

/**
 * Checks the link the operator pasted. It must be https (plain http only for this computer, for testing)
 * and must not carry a name or password.
 */
export function checkLink(input: string): { readonly ok: true; readonly url: string } | { readonly ok: false; readonly message: string } {
  const raw = input.trim();
  if (raw === '') return { ok: false, message: 'Paste the link from Xalt first.' };
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, message: 'That does not look like a link.' };
  }
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) return { ok: false, message: 'The link must start with https://.' };
  if (url.username !== '' || url.password !== '') return { ok: false, message: 'That link has a name or password in it, so it was refused.' };
  if (!/\/presenter\/[A-Za-z0-9_-]{20,}(\.json)?$/.test(url.pathname)) return { ok: false, message: 'That is not an X-Presenter link from Xalt. Make one in Xalt under your profile.' };
  url.hash = '';
  return { ok: true, url: url.toString() };
}

/** A copy of the link that is safe to show or log: the secret part is hidden. */
export function maskLink(url: string): string {
  return url.replace(/(\/presenter\/)([A-Za-z0-9_-]{4})[A-Za-z0-9_-]*/, '$1$2...');
}

export type PlannedItem =
  | { readonly type: 'song'; readonly title: string; readonly source: string; readonly cue: string }
  | { readonly type: 'draft'; readonly draft: ItemDraft; readonly cue: string };

export interface ServicePlan {
  readonly title: string;
  readonly date: string;
  readonly items: readonly PlannedItem[];
}

/** ChordPro text for a song, with the title, writer, key and licence number added when the chart lacks them. */
export function songSource(song: XaltSong): string {
  const has = (name: string): boolean => new RegExp(`^\\s*\\{\\s*${name}\\s*:`, 'im').test(song.chart);
  const head: string[] = [];
  if (!has('title')) head.push(`{title: ${song.title}}`);
  if (song.writer && !has('author') && !has('artist')) head.push(`{author: ${song.writer}}`);
  if (song.key && !has('key')) head.push(`{key: ${song.key}}`);
  if (song.ccli && !has('ccli')) head.push(`{ccli: ${song.ccli}}`);
  return head.length > 0 ? `${head.join('\n')}\n${song.chart}` : song.chart;
}

/** Turns one Xalt service into the items X-Presenter will add. Headings are left out. */
export function planService(service: XaltService): ServicePlan {
  const items: PlannedItem[] = [];
  for (const entry of service.entries) {
    if (entry.kind === 'header') continue;
    const cue = entry.notes ?? '';
    if (entry.kind === 'song' && entry.song) {
      items.push({ type: 'song', title: entry.song.title, source: songSource(entry.song), cue });
    } else if (/^welcome\b/i.test(entry.title)) {
      items.push({ type: 'draft', draft: { kind: 'welcome' }, cue });
    } else {
      items.push({ type: 'draft', draft: { kind: 'notice', title: entry.title, body: entry.notes ?? entry.title }, cue: '' });
    }
  }
  return { title: service.title, date: service.date, items };
}

/** Songs are matched by title, ignoring case, spaces and punctuation. */
export function songKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Hosts a one-click connect link may name. The site you already use is allowed too, so a test copy of Xalt still works. */
export const XALT_HOSTS: readonly string[] = ['xaltteams.com', 'www.xaltteams.com'];

export type ConnectResult =
  | { readonly ok: true; readonly link: string; readonly host: string; readonly serviceId: string | null }
  | { readonly ok: false; readonly message: string };

/**
 * Checks an xpresenter://xalt?link=<feed link>[&service=<id>] address, which Xalt's "Open in X-Presenter" button opens.
 * Anything that is not exactly that shape is refused. The feed link must be https on a known Xalt host
 * with the standard path and nothing extra, so a web page cannot point the app at another site.
 */
export function parseConnectUrl(raw: string, extraHosts: readonly string[] = []): ConnectResult {
  const bad = (message: string): ConnectResult => ({ ok: false, message });
  if (raw.length > 2000) return bad('That Xalt address was too long, so it was ignored.');
  let outer: URL;
  try {
    outer = new URL(raw);
  } catch {
    return bad('That Xalt address could not be read.');
  }
  if (outer.protocol !== 'xpresenter:' || outer.hostname.toLowerCase() !== 'xalt' || (outer.pathname !== '' && outer.pathname !== '/')) {
    return bad('That is not an address X-Presenter understands.');
  }
  const links = outer.searchParams.getAll('link');
  const services = outer.searchParams.getAll('service');
  if (links.length !== 1 || services.length > 1) return bad('That Xalt address was not in the expected form.');

  let feed: URL;
  try {
    feed = new URL(links[0] ?? '');
  } catch {
    return bad('The link inside the Xalt address could not be read.');
  }
  const hosts = [...XALT_HOSTS, ...extraHosts].map((h) => h.toLowerCase());
  const host = feed.hostname.toLowerCase();
  if (feed.protocol !== 'https:' || feed.username !== '' || feed.password !== '' || feed.port !== '') {
    return bad('The Xalt link must be a plain https address.');
  }
  if (!hosts.includes(host)) return bad('That link is not from Xalt, so it was refused.');
  if (!/^\/presenter\/[0-9a-f]{64}\.json$/.test(feed.pathname) || feed.search !== '' || feed.hash !== '') {
    return bad('That is not an X-Presenter link from Xalt.');
  }
  const serviceId = services[0] ?? null;
  if (serviceId !== null && !/^[A-Za-z0-9_-]{1,80}$/.test(serviceId)) return bad('The service named in the Xalt address was not valid.');
  return { ok: true, link: `https://${host}${feed.pathname}`, host, serviceId };
}
