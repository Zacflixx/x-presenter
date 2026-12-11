import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { cleanImportedSlides, DEFAULT_WELCOME } from '../core/decks';
import type { Cursor } from '../core/presenter';
import { isAudioName, isMediaName, isPictureName, isVideoName } from '../core/media';
import { cleanProp, MAX_PROPS, SAMPLE_PROPS } from '../core/props';
import { cleanTitle, isIsoDate, newService, START_CURSOR } from '../core/services';
import type { ServiceRecord } from '../core/services';
import { DEFAULT_BACKGROUND, isHexColor } from '../core/style';
import { DEFAULT_PLANNED_MIN, EMPTY_TIMERS } from '../core/timers';
import type { AudioDevice, Background, CountdownState, MediaEntry, Prop, QuickMessage, ServiceTimers, SetlistItem, Welcome } from '../core/types';

export interface StoredSong {
  readonly id: string;
  readonly title: string;
  readonly source: string;
  readonly background?: Background;
  readonly maxLines?: number;
}

export interface StoredScreen {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Kept under its old name too, since the projector was the first screen. */
export type StoredProjector = StoredScreen;

import { isTranslationId } from '../core/bible';
import type { TranslationId } from '../core/bible';
import { DEFAULT_CUES, parseCues } from '../core/cues';
import type { StageCue } from '../core/cues';
import { parseUsage } from '../core/licence';
import type { UsageEntry } from '../core/licence';
import { checkLink } from '../core/xalt';

export interface StoredSettings {
  readonly projector: StoredScreen | null;
  readonly stage: StoredScreen | null;
  readonly remoteToken: string;
  readonly remotePort: number;
  readonly welcome: Welcome;
  readonly defaultBackground: Background;
  readonly messages: readonly QuickMessage[];
  readonly media: readonly MediaEntry[];
  readonly showChords: boolean;
  readonly props: readonly Prop[];
  readonly audioDevice: AudioDevice | null;
  /** The private Xalt setlist link. Kept only in the main process. */
  readonly xaltLink: string | null;
  /** Saved cues for the stage display. */
  readonly stageCues: readonly StageCue[];
  /** The Bible translation the Scripture window starts with. */
  readonly bibleTranslation: TranslationId;
  /** Show a small credit line on the first slide of each song. */
  readonly showCredit: boolean;
  /** Off for a church that does not use CCLI: hides the licence tools and stops noting songs shown. */
  readonly licenceTools: boolean;
  /** Songs shown, one entry per song per day, for the licence report. */
  readonly usage: readonly UsageEntry[];
}

export interface StoredData {
  readonly songs: readonly StoredSong[];
  readonly services: readonly ServiceRecord[];
  readonly currentServiceId: string;
  readonly settings: StoredSettings;
}

export interface Persistence {
  /** Returns null when nothing has been saved yet (first run). */
  load(): StoredData | null;
  save(data: StoredData): void;
}

export const DEFAULT_REMOTE_PORT = 8080;

/** Starter quick messages. Edit them from the Timers & messages panel. */
export const DEFAULT_MESSAGES: readonly QuickMessage[] = [
  { id: 'm-phones', text: 'Please silence your phones' },
  { id: 'm-creche', text: 'Creche is on the first floor' }
];

/** Things the loader needs from outside, so it stays testable. */
export interface LoadDeps {
  readonly newToken: () => string;
  readonly newId: () => string;
  /** Today as YYYY-MM-DD, used to date a service migrated from an older save file. */
  readonly today: () => string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNum(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

const isPicture = isPictureName;

function parseBackground(raw: unknown): Background | null {
  if (!isRecord(raw)) return null;
  if (raw.kind === 'color' && typeof raw.color === 'string' && isHexColor(raw.color)) {
    return { kind: 'color', color: raw.color };
  }
  if (
    raw.kind === 'gradient' &&
    typeof raw.from === 'string' &&
    typeof raw.to === 'string' &&
    isHexColor(raw.from) &&
    isHexColor(raw.to) &&
    isNum(raw.angle)
  ) {
    return { kind: 'gradient', from: raw.from, to: raw.to, angle: raw.angle };
  }
  if (raw.kind === 'image' && typeof raw.file === 'string' && isPicture(raw.file) && isNum(raw.maxLuminance)) {
    return { kind: 'image', file: raw.file, maxLuminance: Math.min(1, Math.max(0, raw.maxLuminance)) };
  }
  if (raw.kind === 'video' && typeof raw.file === 'string' && isMediaName(raw.file) && isVideoName(raw.file) && isNum(raw.maxLuminance)) {
    const poster = typeof raw.poster === 'string' && isPicture(raw.poster) ? raw.poster : null;
    return { kind: 'video', file: raw.file, poster, maxLuminance: Math.min(1, Math.max(0, raw.maxLuminance)) };
  }
  return null;
}

function parseScreen(raw: unknown): StoredScreen | null {
  if (isRecord(raw) && isNum(raw.id) && isNum(raw.x) && isNum(raw.y) && isNum(raw.width) && isNum(raw.height)) {
    return { id: raw.id, x: raw.x, y: raw.y, width: raw.width, height: raw.height };
  }
  return null;
}

function parseCursor(raw: unknown): Cursor {
  if (isRecord(raw) && isNum(raw.itemIndex) && isNum(raw.sectionIndex) && isNum(raw.slideIndex)) {
    return { itemIndex: raw.itemIndex, sectionIndex: raw.sectionIndex, slideIndex: raw.slideIndex };
  }
  return START_CURSOR;
}

function parseItem(raw: unknown, songIds: ReadonlySet<string>): SetlistItem | null {
  if (!isRecord(raw) || typeof raw.id !== 'string') return null;
  const order = Array.isArray(raw.order) && raw.order.length <= 500 && (raw.order as unknown[]).every((n) => typeof n === 'number' && Number.isInteger(n) && n >= 0) ? { order: raw.order as number[] } : {};
  const orderOf = order.order && typeof raw.orderOf === 'number' && Number.isInteger(raw.orderOf) && raw.orderOf > 0 && raw.orderOf <= 2000 ? { orderOf: raw.orderOf } : {};
  const common = {
    id: raw.id,
    ...order,
    ...orderOf,
    ...(typeof raw.cue === 'string' && raw.cue.trim() !== '' ? { cue: raw.cue.slice(0, 300) } : {}),
    ...(parseBackground(raw.background) ? { background: parseBackground(raw.background) as Background } : {})
  };
  const kind = raw.kind ?? 'song'; // older save files had songs only
  switch (kind) {
    case 'song':
      return typeof raw.songId === 'string' && songIds.has(raw.songId) ? { ...common, kind: 'song', songId: raw.songId } : null;
    case 'notice':
      return typeof raw.title === 'string' && typeof raw.body === 'string'
        ? { ...common, kind: 'notice', title: raw.title.slice(0, 120), body: raw.body.slice(0, 5000) }
        : null;
    case 'reading':
      return typeof raw.reference === 'string' && typeof raw.text === 'string'
        ? { ...common, kind: 'reading', reference: raw.reference.slice(0, 120), text: raw.text.slice(0, 20000) }
        : null;
    case 'welcome':
      return { ...common, kind: 'welcome' };
    case 'header':
      return typeof raw.title === 'string' ? { ...common, kind: 'header', title: raw.title.slice(0, 120) } : null;
    case 'closing':
      return typeof raw.text === 'string' ? { ...common, kind: 'closing', text: raw.text.slice(0, 2000) } : null;
    case 'slides': {
      const slides = cleanImportedSlides(raw.slides);
      return typeof raw.title === 'string' && slides.length > 0 ? { ...common, kind: 'slides', title: raw.title.slice(0, 120), slides } : null;
    }
    case 'countdown':
      return typeof raw.title === 'string' && isNum(raw.minutes)
        ? { ...common, kind: 'countdown', title: raw.title.slice(0, 120), minutes: Math.min(180, Math.max(1, Math.round(raw.minutes))) }
        : null;
    default:
      return null;
  }
}

function parseItems(raw: unknown, songIds: ReadonlySet<string>): SetlistItem[] {
  if (!Array.isArray(raw)) return [];
  const items: SetlistItem[] = [];
  for (const entry of raw as unknown[]) {
    const item = parseItem(entry, songIds);
    if (item) items.push(item);
  }
  return items;
}

function parseTimers(raw: unknown): ServiceTimers {
  if (!isRecord(raw)) return EMPTY_TIMERS;
  const c = isRecord(raw.clock) ? raw.clock : {};
  const clock = {
    startedAt: isNum(c.startedAt) ? c.startedAt : null,
    elapsedMs: isNum(c.elapsedMs) && c.elapsedMs >= 0 ? c.elapsedMs : 0,
    plannedMin: isNum(c.plannedMin) ? Math.min(600, Math.max(1, Math.round(c.plannedMin))) : DEFAULT_PLANNED_MIN
  };
  const countdowns: Record<string, CountdownState> = {};
  if (isRecord(raw.countdowns)) {
    for (const [id, v] of Object.entries(raw.countdowns)) {
      if (isRecord(v) && isNum(v.remainingMs)) countdowns[id] = { endsAt: isNum(v.endsAt) ? v.endsAt : null, remainingMs: Math.max(0, v.remainingMs) };
    }
  }
  return { clock, countdowns };
}

function parseMessages(raw: unknown): QuickMessage[] | null {
  if (!Array.isArray(raw)) return null;
  const out: QuickMessage[] = [];
  for (const m of raw as unknown[]) {
    if (isRecord(m) && typeof m.id === 'string' && typeof m.text === 'string' && m.text.trim() !== '') out.push({ id: m.id, text: m.text.slice(0, 120) });
  }
  return out.slice(0, 20);
}

function parseMedia(raw: unknown): MediaEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: MediaEntry[] = [];
  for (const m of raw as unknown[]) {
    if (isRecord(m) && typeof m.file === 'string' && isMediaName(m.file) && isNum(m.maxLuminance)) {
      const kind = isVideoName(m.file) ? 'video' : isAudioName(m.file) ? 'audio' : 'image';
      const poster = kind === 'video' && typeof m.poster === 'string' && isPicture(m.poster) ? { poster: m.poster } : {};
      const duration = kind === 'audio' && isNum(m.durationMs) && m.durationMs >= 0 ? { durationMs: Math.round(m.durationMs) } : {};
      const fallback = kind === 'video' ? 'Loop' : kind === 'audio' ? 'Track' : 'Picture';
      out.push({ kind, file: m.file, ...poster, ...duration, name: typeof m.name === 'string' ? m.name.slice(0, 60) : fallback, maxLuminance: Math.min(1, Math.max(0, m.maxLuminance)) });
    }
  }
  return out.slice(0, 200);
}

function parseProps(raw: unknown): Prop[] | null {
  if (!Array.isArray(raw)) return null;
  const out: Prop[] = [];
  for (const p of raw as unknown[]) {
    if (!isRecord(p) || typeof p.id !== 'string' || p.id === '') continue;
    const candidate = {
      id: p.id,
      kind: p.kind as Prop['kind'],
      name: typeof p.name === 'string' ? p.name : '',
      title: typeof p.title === 'string' ? p.title : '',
      subtitle: typeof p.subtitle === 'string' ? p.subtitle : '',
      image: typeof p.image === 'string' ? p.image : null,
      position: p.position as Prop['position'],
      size: typeof p.size === 'number' ? p.size : 30
    };
    const clean = cleanProp(candidate, p.id, isPicture);
    if (clean) out.push(clean);
  }
  return out.slice(0, MAX_PROPS);
}

function parseAudioDevice(raw: unknown): AudioDevice | null {
  return isRecord(raw) && typeof raw.id === 'string' && raw.id !== '' && typeof raw.label === 'string'
    ? { id: raw.id.slice(0, 200), label: raw.label.slice(0, 200) }
    : null;
}

function parseWelcome(raw: unknown): Welcome {
  if (!isRecord(raw)) return DEFAULT_WELCOME;
  const text = typeof raw.text === 'string' ? raw.text.slice(0, 400) : DEFAULT_WELCOME.text;
  const image = typeof raw.image === 'string' && isPicture(raw.image) ? raw.image : null;
  return { text, image };
}

/** Reads saved data defensively: anything malformed is dropped rather than crashing the app. */
export function parseStoredData(raw: unknown, deps: LoadDeps): StoredData | null {
  if (!isRecord(raw)) return null;

  const songs: StoredSong[] = [];
  if (Array.isArray(raw.songs)) {
    for (const s of raw.songs as unknown[]) {
      if (isRecord(s) && typeof s.id === 'string' && typeof s.title === 'string' && typeof s.source === 'string') {
        const background = parseBackground(s.background);
        const maxLines =
          typeof s.maxLines === 'number' && Number.isInteger(s.maxLines) && s.maxLines >= 1 && s.maxLines <= 8 ? s.maxLines : undefined;
        songs.push({
          id: s.id,
          title: s.title,
          source: s.source,
          ...(background ? { background } : {}),
          ...(maxLines !== undefined ? { maxLines } : {})
        });
      }
    }
  }
  const songIds = new Set(songs.map((s) => s.id));

  const services: ServiceRecord[] = [];
  if (Array.isArray(raw.services)) {
    for (const s of raw.services as unknown[]) {
      if (isRecord(s) && typeof s.id === 'string' && typeof s.title === 'string') {
        services.push({
          id: s.id,
          title: cleanTitle(s.title),
          date: typeof s.date === 'string' && isIsoDate(s.date) ? s.date : deps.today(),
          items: parseItems(s.items, songIds),
          cursor: parseCursor(s.cursor),
          timers: parseTimers(s.timers)
        });
      }
    }
  } else if (Array.isArray(raw.setlist)) {
    // Save file from the first version: one setlist, no dates.
    const title = typeof raw.serviceTitle === 'string' ? raw.serviceTitle : '';
    services.push({
      ...newService(deps.newId(), title, deps.today()),
      items: parseItems(raw.setlist, songIds),
      cursor: parseCursor(raw.cursor),
      timers: EMPTY_TIMERS
    });
  }

  const currentServiceId =
    typeof raw.currentServiceId === 'string' && services.some((s) => s.id === raw.currentServiceId)
      ? raw.currentServiceId
      : (services[0]?.id ?? '');

  const st = isRecord(raw.settings) ? raw.settings : {};
  let remoteToken = '';
  let remotePort = DEFAULT_REMOTE_PORT;
  if (typeof st.remoteToken === 'string' && st.remoteToken.length >= 8) remoteToken = st.remoteToken;
  if (isNum(st.remotePort) && st.remotePort >= 1024 && st.remotePort <= 65535) remotePort = st.remotePort;

  return {
    songs,
    services,
    currentServiceId,
    settings: {
      projector: parseScreen(st.projector),
      stage: parseScreen(st.stage),
      remoteToken: remoteToken || deps.newToken(),
      remotePort,
      welcome: parseWelcome(st.welcome),
      defaultBackground: parseBackground(st.defaultBackground) ?? DEFAULT_BACKGROUND,
      messages: parseMessages(st.messages) ?? DEFAULT_MESSAGES,
      media: parseMedia(st.media),
      showChords: st.showChords === true,
      props: parseProps(st.props) ?? SAMPLE_PROPS,
      audioDevice: parseAudioDevice(st.audioDevice),
      xaltLink: typeof st.xaltLink === 'string' && checkLink(st.xaltLink).ok ? st.xaltLink : null,
      stageCues: parseCues(st.stageCues) ?? DEFAULT_CUES,
      bibleTranslation: isTranslationId(st.bibleTranslation) ? st.bibleTranslation : 'web',
      showCredit: st.showCredit === true,
      licenceTools: st.licenceTools !== false,
      usage: parseUsage(st.usage)
    }
  };
}

/**
 * Saves to one JSON file. Writes a temporary file first and swaps it in, keeping the
 * previous version as .bak, so a crash or power cut mid-save cannot lose the library.
 */
export class FilePersistence implements Persistence {
  constructor(
    private readonly path: string,
    private readonly deps: LoadDeps
  ) {}

  load(): StoredData | null {
    for (const candidate of [this.path, `${this.path}.bak`]) {
      if (!existsSync(candidate)) continue;
      try {
        const parsed = parseStoredData(JSON.parse(readFileSync(candidate, 'utf8')) as unknown, this.deps);
        if (parsed) return parsed;
      } catch {
        // Corrupt file: fall through to the backup.
      }
    }
    return null;
  }

  save(data: StoredData): void {
    mkdirSync(dirname(this.path), { recursive: true });
    const tmp = `${this.path}.tmp`;
    writeFileSync(tmp, JSON.stringify({ version: 2, ...data }, null, 2), 'utf8');
    if (existsSync(this.path)) copyFileSync(this.path, `${this.path}.bak`);
    renameSync(tmp, this.path);
  }
}

