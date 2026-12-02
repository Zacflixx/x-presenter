/**
 * "Sign in with Xalt": checks what the Xalt API sends (see docs/xalt-api.md). Pure code, no network.
 * Everything that comes back is untrusted text, so it is checked and trimmed before use.
 */
import { parseFeed, XALT_FEED_VERSION, XALT_HOSTS } from './xalt';
import type { XaltService, XaltSong } from './xalt';

export const XALT_API_BASE = 'https://xaltteams.com';

export interface PairingStart {
  /** The code to show, for example ABCD-EFGH. */
  readonly code: string;
  /** Kept in memory only while connecting. */
  readonly secret: string;
  /** When the code runs out, in milliseconds since 1970. */
  readonly expiresAt: number;
  /** The Xalt page where the person checks the code and presses Allow. */
  readonly verifyUrl: string;
}

export type ClaimResult =
  | { readonly status: 'pending' }
  | { readonly status: 'approved'; readonly token: string }
  | { readonly status: 'expired' }
  | { readonly status: 'unknown' };

export interface XaltServiceSummary {
  readonly id: string;
  readonly title: string;
  /** YYYY-MM-DD in the church's own time zone. */
  readonly date: string;
  readonly startsAt: string | null;
  readonly teamName: string;
  readonly songCount: number;
}

export interface XaltLibrarySong {
  readonly id: string;
  readonly title: string;
  readonly writer: string | null;
  readonly ccli: string | null;
  readonly defaultKey: string | null;
  /** False when Xalt has no chart for it, so there is nothing to show. */
  readonly hasChart: boolean;
}

/** What the screens get back from a call: a result, or a plain message. */
export type Reply<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly message: string };

/** The connection as the operator sees it. The key itself never leaves the main process. */
export interface XaltConnectInfo {
  readonly connected: boolean;
  /** The name this computer was given in Xalt's list of connected apps. */
  readonly deviceName: string | null;
  readonly phase: 'idle' | 'waiting' | 'error';
  readonly code: string | null;
  readonly expiresAt: number | null;
  readonly message: string | null;
}

export const NOT_CONNECTED: XaltConnectInfo = { connected: false, deviceName: null, phase: 'idle', code: null, expiresAt: null, message: null };

const MAX_SERVICES = 100;
const MAX_SONGS = 3000;
const MAX_CHART = 65536;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const t = value.split(String.fromCharCode(0)).join('').trim();
  return t === '' ? null : t.slice(0, max);
}

/** A key such as G, Bb, F#m. Anything else is dropped. */
export function checkKey(value: unknown): string | null {
  const k = text(value, 4);
  return k !== null && /^[A-G][#b]?m?$/.test(k) ? k : null;
}

/** The page to open in the browser: https, on Xalt's own site, under /app/connect. Anything else is refused. */
export function checkVerifyUrl(value: unknown, extraHosts: readonly string[] = []): string | null {
  if (typeof value !== 'string' || value.length > 500) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  const hosts = [...XALT_HOSTS, ...extraHosts].map((h) => h.toLowerCase());
  if (url.protocol !== 'https:' || url.username !== '' || url.password !== '' || url.port !== '') return null;
  if (!hosts.includes(url.hostname.toLowerCase()) || !/^\/app\/connect\/?$/.test(url.pathname)) return null;
  url.hash = '';
  return url.toString();
}

export function parsePairingStart(value: unknown): PairingStart | null {
  if (!isRecord(value)) return null;
  const code = text(value['code'], 20);
  const secret = text(value['secret'], 100);
  const verifyUrl = checkVerifyUrl(value['verifyUrl']);
  const expires = typeof value['expiresAt'] === 'string' ? Date.parse(value['expiresAt']) : NaN;
  if (!code || !/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code) || !secret || !/^[0-9a-f]{64}$/.test(secret) || !verifyUrl || !Number.isFinite(expires)) return null;
  return { code, secret, expiresAt: expires, verifyUrl };
}

export function parseClaim(value: unknown): ClaimResult | null {
  if (!isRecord(value)) return null;
  switch (value['status']) {
    case 'pending':
      return { status: 'pending' };
    case 'expired':
      return { status: 'expired' };
    case 'unknown':
      return { status: 'unknown' };
    case 'approved': {
      const token = text(value['token'], 100);
      return token !== null && /^[0-9a-f]{64}$/.test(token) ? { status: 'approved', token } : null;
    }
    default:
      return null;
  }
}

export function parseServiceList(value: unknown): XaltServiceSummary[] | null {
  if (!isRecord(value) || !Array.isArray(value['services'])) return null;
  const out: XaltServiceSummary[] = [];
  for (const raw of value['services'].slice(0, MAX_SERVICES)) {
    if (!isRecord(raw)) continue;
    const id = text(raw['id'], 80);
    const title = text(raw['title'], 120);
    const date = text(raw['date'], 10);
    if (!id || !title || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^[A-Za-z0-9_-]+$/.test(id)) continue;
    const count = raw['songCount'];
    out.push({
      id,
      title,
      date,
      startsAt: text(raw['startsAt'], 40),
      teamName: text(raw['teamName'], 120) ?? '',
      songCount: typeof count === 'number' && Number.isFinite(count) && count >= 0 ? Math.min(Math.round(count), 999) : 0
    });
  }
  return out;
}

/** One service, in exactly the shape of a service in the link feed, so the same builder is used. */
export function parseServiceDetail(value: unknown): XaltService | null {
  if (!isRecord(value) || !isRecord(value['service'])) return null;
  const checked = parseFeed({ version: XALT_FEED_VERSION, services: [value['service']] });
  return checked.ok ? (checked.feed.services[0] ?? null) : null;
}

export function parseSongList(value: unknown): XaltLibrarySong[] | null {
  if (!isRecord(value) || !Array.isArray(value['songs'])) return null;
  const out: XaltLibrarySong[] = [];
  for (const raw of value['songs'].slice(0, MAX_SONGS)) {
    if (!isRecord(raw)) continue;
    const id = text(raw['id'], 80);
    const title = text(raw['title'], 200);
    if (!id || !title || !/^[A-Za-z0-9_-]+$/.test(id)) continue;
    out.push({ id, title, writer: text(raw['writer'], 200), ccli: text(raw['ccli'], 20), defaultKey: checkKey(raw['defaultKey']), hasChart: raw['hasChart'] === true });
  }
  return out;
}

/** One song with its chart, ready to add to the library. `fallbackKey` is used when Xalt names no key. */
export function parseSongDetail(value: unknown, fallbackKey: string | null = null): XaltSong | null {
  if (!isRecord(value) || !isRecord(value['song'])) return null;
  const s = value['song'];
  const title = text(s['title'], 200);
  const chart = typeof s['chart'] === 'string' ? s['chart'].split(String.fromCharCode(0)).join('').slice(0, MAX_CHART) : '';
  if (!title || chart.trim() === '') return null;
  return { title, writer: text(s['writer'], 200), ccli: text(s['ccli'], 20), key: checkKey(s['key']) ?? checkKey(s['defaultKey']) ?? fallbackKey, chart };
}
