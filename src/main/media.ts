import { randomUUID } from 'node:crypto';
import { copyFileSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { BrowserWindow, nativeImage } from 'electron';
import { AUDIO_EXTENSIONS, MAX_AUDIO_BYTES, MAX_VIDEO_BYTES, VIDEO_EXTENSIONS } from '../core/media';
import { luminanceOfRgb } from '../core/style';
import type { MediaRef } from '../core/types';

const MAX_BYTES = 25 * 1024 * 1024;
const MAX_WIDTH = 1920;
const MAX_HEIGHT = 1080;
const SAMPLE = 16;

export const MEDIA_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'];

/**
 * Copies a picture into the app's media folder, shrunk to at most 1920 x 1080, and measures
 * how bright its brightest area is so a dark overlay can keep text readable.
 * Throws a short message if the file is not a usable picture.
 */
export function importImage(sourcePath: string, mediaDir: string): MediaRef {
  const ext = extname(sourcePath).slice(1).toLowerCase();
  if (!MEDIA_EXTENSIONS.includes(ext)) throw new Error('That is not a picture file.');
  let size: number;
  try {
    size = statSync(sourcePath).size;
  } catch {
    throw new Error('That picture could not be read.');
  }
  if (size > MAX_BYTES) throw new Error('That picture is too large (over 25 MB).');

  let image = nativeImage.createFromPath(sourcePath);
  if (image.isEmpty()) throw new Error('That picture could not be read.');

  const { width, height } = image.getSize();
  if (width > MAX_WIDTH || height > MAX_HEIGHT) {
    const scale = Math.min(MAX_WIDTH / width, MAX_HEIGHT / height);
    image = image.resize({ width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)), quality: 'best' });
  }

  // Keep transparency for PNG logos; everything else becomes a JPEG.
  const keepPng = ext === 'png';
  const file = `${randomUUID()}.${keepPng ? 'png' : 'jpg'}`;
  mkdirSync(mediaDir, { recursive: true });
  writeFileSync(join(mediaDir, file), keepPng ? image.toPNG() : image.toJPEG(88));

  return { kind: 'image', file, name: basename(sourcePath, extname(sourcePath)).slice(0, 60) || 'Picture', maxLuminance: brightestArea(image) };
}

/**
 * Stores a picture that was read out of another file (a PowerPoint slide's picture) in the media folder, shrunk to at most
 * 1920 x 1080. Returns its file name, or null when it cannot be used (for example vector graphics).
 */
export function importImageBuffer(data: Buffer, mediaDir: string): string | null {
  if (data.length === 0 || data.length > MAX_BYTES) return null;
  let image = nativeImage.createFromBuffer(data);
  if (image.isEmpty()) return null;
  const { width, height } = image.getSize();
  if (width > MAX_WIDTH || height > MAX_HEIGHT) {
    const scale = Math.min(MAX_WIDTH / width, MAX_HEIGHT / height);
    image = image.resize({ width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)), quality: 'best' });
  }
  const isPng = data.length > 8 && data.readUInt32BE(0) === 0x89504e47;
  const file = `${randomUUID()}.${isPng ? 'png' : 'jpg'}`;
  mkdirSync(mediaDir, { recursive: true });
  writeFileSync(join(mediaDir, file), isPng ? image.toPNG() : image.toJPEG(88));
  return file;
}

/** Luminance (0 to 1) of the brightest cell when the picture is reduced to 16 x 16. */
function brightestArea(image: Electron.NativeImage): number {
  const small = image.resize({ width: SAMPLE, height: SAMPLE, quality: 'good' });
  const { width, height } = small.getSize();
  const bitmap = small.toBitmap(); // 4 bytes per pixel: blue, green, red, alpha
  let max = 0;
  for (let i = 0; i + 3 < width * height * 4; i += 4) {
    const b = bitmap[i] ?? 0;
    const g = bitmap[i + 1] ?? 0;
    const r = bitmap[i + 2] ?? 0;
    max = Math.max(max, luminanceOfRgb(r, g, b));
  }
  return max;
}

// ---------- video loops ----------

/** Runs in a hidden page: opens the video, looks at five frames, and returns how bright it gets and a poster frame. */
const PROBE_SCRIPT = `(async (src) => {
  const v = document.createElement('video');
  v.muted = true;
  v.preload = 'auto';
  document.body.appendChild(v);
  await new Promise((resolve, reject) => {
    v.onloadeddata = resolve;
    v.onerror = () => reject(new Error('decode'));
    v.src = src;
  });
  const duration = v.duration;
  if (!Number.isFinite(duration) || duration <= 0 || duration > 1800) throw new Error('duration');
  const channel = (c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
  const small = document.createElement('canvas'); small.width = 16; small.height = 16;
  const sctx = small.getContext('2d', { willReadFrequently: true });
  const big = document.createElement('canvas'); big.width = 640; big.height = 360;
  const bctx = big.getContext('2d');
  let max = 0;
  let poster = null;
  for (const at of [0.02, 0.25, 0.5, 0.75, 0.95]) {
    await new Promise((resolve) => { v.onseeked = resolve; v.currentTime = duration * at; });
    sctx.drawImage(v, 0, 0, 16, 16);
    const d = sctx.getImageData(0, 0, 16, 16).data;
    for (let i = 0; i < d.length; i += 4) {
      max = Math.max(max, 0.2126 * channel(d[i]) + 0.7152 * channel(d[i + 1]) + 0.0722 * channel(d[i + 2]));
    }
    if (at === 0.25) { bctx.drawImage(v, 0, 0, 640, 360); poster = big.toDataURL('image/jpeg', 0.85); }
  }
  return { max, duration, poster };
})`;

interface ProbeResult {
  readonly max: number;
  readonly duration: number;
  readonly poster: string | null;
}

async function probeVideo(path: string): Promise<ProbeResult> {
  // A hidden page with web security off, so the video's frames can be read. It only ever opens our own copy of the file.
  const win = new BrowserWindow({
    show: false,
    width: 640,
    height: 360,
    webPreferences: { webSecurity: false, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false }
  });
  try {
    await win.loadURL('data:text/html;charset=utf-8,<html><body></body></html>');
    const run = win.webContents.executeJavaScript(`${PROBE_SCRIPT}(${JSON.stringify(pathToFileURL(path).toString())})`) as Promise<ProbeResult>;
    const timeout = new Promise<never>((_resolve, reject) => setTimeout(() => reject(new Error('timeout')), 45000));
    return await Promise.race([run, timeout]);
  } finally {
    win.destroy();
  }
}

/**
 * Copies a short video into the media folder, checks that it plays, saves a poster frame, and measures
 * how bright it gets so a dark layer can keep text readable. Throws a short message if it cannot be used.
 */
export async function importVideo(sourcePath: string, mediaDir: string): Promise<MediaRef> {
  const ext = extname(sourcePath).slice(1).toLowerCase();
  if (!VIDEO_EXTENSIONS.includes(ext)) throw new Error('That is not an MP4 or WebM video.');
  let size: number;
  try {
    size = statSync(sourcePath).size;
  } catch {
    throw new Error('That video could not be read.');
  }
  if (size > MAX_VIDEO_BYTES) throw new Error('That video is too large (over 500 MB). Use a shorter loop.');

  const id = randomUUID();
  const file = `${id}.${ext === 'webm' ? 'webm' : 'mp4'}`;
  const posterFile = `${id}-poster.jpg`;
  mkdirSync(mediaDir, { recursive: true });
  const target = join(mediaDir, file);
  copyFileSync(sourcePath, target);
  try {
    const probe = await probeVideo(target);
    let poster: string | undefined;
    if (probe.poster) {
      const image = nativeImage.createFromDataURL(probe.poster);
      if (!image.isEmpty()) {
        writeFileSync(join(mediaDir, posterFile), image.toJPEG(85));
        poster = posterFile;
      }
    }
    return {
      kind: 'video',
      file,
      ...(poster ? { poster } : {}),
      name: basename(sourcePath, extname(sourcePath)).slice(0, 60) || 'Loop',
      maxLuminance: Math.min(1, Math.max(0, probe.max))
    };
  } catch {
    rmSync(target, { force: true });
    throw new Error('That video could not be played. Try an MP4 (H.264) or a WebM file.');
  }
}

// ---------- audio tracks ----------

/** Runs in a hidden page: loads the track and reports how long it is. It must actually decode, not just have the right name. */
const AUDIO_PROBE_SCRIPT = `(async (src) => {
  const a = new Audio();
  a.preload = 'auto';
  await new Promise((resolve, reject) => {
    a.onloadedmetadata = resolve;
    a.onerror = () => reject(new Error('decode'));
    a.src = src;
  });
  if (!Number.isFinite(a.duration) || a.duration <= 0 || a.duration > 14400) throw new Error('duration');
  return { duration: a.duration };
})`;

async function probeAudio(path: string): Promise<number> {
  const win = new BrowserWindow({
    show: false,
    width: 200,
    height: 100,
    webPreferences: { webSecurity: false, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false }
  });
  try {
    await win.loadURL('data:text/html;charset=utf-8,<html><body></body></html>');
    const run = win.webContents.executeJavaScript(`${AUDIO_PROBE_SCRIPT}(${JSON.stringify(pathToFileURL(path).toString())})`) as Promise<{ duration: number }>;
    const timeout = new Promise<never>((_resolve, reject) => setTimeout(() => reject(new Error('timeout')), 30000));
    return Math.round((await Promise.race([run, timeout])).duration * 1000);
  } finally {
    win.destroy();
  }
}

/**
 * Copies an audio track into the media folder and checks that it plays and how long it is.
 * Throws a short message if it cannot be used.
 */
export async function importAudio(sourcePath: string, mediaDir: string): Promise<MediaRef> {
  const ext = extname(sourcePath).slice(1).toLowerCase();
  if (!AUDIO_EXTENSIONS.includes(ext)) throw new Error('That is not an MP3, WAV, OGG, M4A or FLAC file.');
  let size: number;
  try {
    size = statSync(sourcePath).size;
  } catch {
    throw new Error('That track could not be read.');
  }
  if (size > MAX_AUDIO_BYTES) throw new Error('That track is too large (over 200 MB).');

  mkdirSync(mediaDir, { recursive: true });
  const file = `${randomUUID()}.${ext}`;
  const target = join(mediaDir, file);
  copyFileSync(sourcePath, target);
  try {
    const durationMs = await probeAudio(target);
    return { kind: 'audio', file, durationMs, name: basename(sourcePath, extname(sourcePath)).slice(0, 60) || 'Track', maxLuminance: 0 };
  } catch {
    rmSync(target, { force: true });
    throw new Error('That track could not be played. Try an MP3 or WAV file.');
  }
}