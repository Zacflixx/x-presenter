import { randomUUID } from 'node:crypto';
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { nativeImage } from 'electron';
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

  return { file, name: basename(sourcePath, extname(sourcePath)).slice(0, 60) || 'Picture', maxLuminance: brightestArea(image) };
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

