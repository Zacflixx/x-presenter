import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync, copyFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Cursor } from '../core/presenter';
import type { SetlistItem } from '../core/types';

export interface StoredSong {
  readonly id: string;
  readonly title: string;
  readonly source: string;
}

export interface StoredProjector {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface StoredSettings {
  readonly projector: StoredProjector | null;
  readonly remoteToken: string;
  readonly remotePort: number;
}

export interface StoredData {
  readonly songs: readonly StoredSong[];
  readonly setlist: readonly SetlistItem[];
  readonly cursor: Cursor;
  readonly serviceTitle: string;
  readonly settings: StoredSettings;
}

export const DEFAULT_SERVICE_TITLE = 'Sunday Service';

export interface Persistence {
  /** Returns null when nothing has been saved yet (first run). */
  load(): StoredData | null;
  save(data: StoredData): void;
}

export const DEFAULT_REMOTE_PORT = 8080;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** Reads saved data defensively: anything malformed is dropped rather than crashing the app. */
export function parseStoredData(raw: unknown, newToken: () => string): StoredData | null {
  if (!isRecord(raw)) return null;

  const songs: StoredSong[] = [];
  if (Array.isArray(raw.songs)) {
    for (const s of raw.songs as unknown[]) {
      if (isRecord(s) && typeof s.id === 'string' && typeof s.title === 'string' && typeof s.source === 'string') {
        songs.push({ id: s.id, title: s.title, source: s.source });
      }
    }
  }

  const songIds = new Set(songs.map((s) => s.id));
  const setlist: SetlistItem[] = [];
  if (Array.isArray(raw.setlist)) {
    for (const i of raw.setlist as unknown[]) {
      if (isRecord(i) && typeof i.id === 'string' && typeof i.songId === 'string' && songIds.has(i.songId)) {
        const cue = typeof i.cue === 'string' && i.cue.trim() !== '' ? i.cue.slice(0, 300) : undefined;
        setlist.push(cue === undefined ? { id: i.id, songId: i.songId } : { id: i.id, songId: i.songId, cue });
      }
    }
  }

  let cursor: Cursor = { itemIndex: 0, sectionIndex: 0, slideIndex: 0 };
  const c = raw.cursor;
  if (isRecord(c) && isInt(c.itemIndex) && isInt(c.sectionIndex) && isInt(c.slideIndex)) {
    cursor = { itemIndex: c.itemIndex, sectionIndex: c.sectionIndex, slideIndex: c.slideIndex };
  }

  let projector: StoredProjector | null = null;
  let remoteToken = '';
  let remotePort = DEFAULT_REMOTE_PORT;
  const st = raw.settings;
  if (isRecord(st)) {
    const p = st.projector;
    if (isRecord(p) && isInt(p.id) && isInt(p.x) && isInt(p.y) && isInt(p.width) && isInt(p.height)) {
      projector = { id: p.id, x: p.x, y: p.y, width: p.width, height: p.height };
    }
    if (typeof st.remoteToken === 'string' && st.remoteToken.length >= 8) remoteToken = st.remoteToken;
    if (isInt(st.remotePort) && st.remotePort >= 1024 && st.remotePort <= 65535) remotePort = st.remotePort;
  }

  const serviceTitle =
    typeof raw.serviceTitle === 'string' && raw.serviceTitle.trim() !== ''
      ? raw.serviceTitle.slice(0, 80)
      : DEFAULT_SERVICE_TITLE;

  return {
    songs,
    setlist,
    cursor,
    serviceTitle,
    settings: { projector, remoteToken: remoteToken || newToken(), remotePort }
  };
}

/**
 * Saves to one JSON file. Writes a temporary file first and swaps it in, keeping the
 * previous version as .bak, so a crash or power cut mid-save cannot lose the library.
 */
export class FilePersistence implements Persistence {
  constructor(
    private readonly path: string,
    private readonly newToken: () => string
  ) {}

  load(): StoredData | null {
    for (const candidate of [this.path, `${this.path}.bak`]) {
      if (!existsSync(candidate)) continue;
      try {
        const parsed = parseStoredData(JSON.parse(readFileSync(candidate, 'utf8')) as unknown, this.newToken);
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
    writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    if (existsSync(this.path)) copyFileSync(this.path, `${this.path}.bak`);
    renameSync(tmp, this.path);
  }
}
