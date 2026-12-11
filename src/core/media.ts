/** File names inside the app's media folder: random lower-case names with a known extension. */
const MEDIA_NAME = /^[a-z0-9-]+\.(png|jpg|mp4|webm|mp3|wav|ogg|m4a|flac)$/;

export function isMediaName(name: string): boolean {
  return MEDIA_NAME.test(name);
}

export function isPictureName(name: string): boolean {
  return MEDIA_NAME.test(name) && /\.(png|jpg)$/.test(name);
}

export function isVideoName(name: string): boolean {
  return MEDIA_NAME.test(name) && /\.(mp4|webm)$/.test(name);
}

export function isAudioName(name: string): boolean {
  return MEDIA_NAME.test(name) && /\.(mp3|wav|ogg|m4a|flac)$/.test(name);
}

/** Video files people can import. A .m4v is the same format as .mp4 and is saved as .mp4. */
export const VIDEO_EXTENSIONS: readonly string[] = ['mp4', 'webm', 'm4v'];
export const IMAGE_EXTENSIONS: readonly string[] = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'];
/** Audio files people can import. */
export const AUDIO_EXTENSIONS: readonly string[] = ['mp3', 'wav', 'ogg', 'm4a', 'flac'];

export const MAX_VIDEO_BYTES = 500 * 1024 * 1024;
export const MAX_AUDIO_BYTES = 200 * 1024 * 1024;
/** A file in the media folder, for the tidy-up. */
export interface MediaFileInfo {
  readonly name: string;
  readonly bytes: number;
  readonly modifiedMs: number;
}

/** Files newer than this are always kept: they may belong to a song or slide that is still being made. */
export const KEEP_NEW_MEDIA_MS = 24 * 60 * 60 * 1000;

/**
 * The media files that nothing uses any more. `inUse` is the saved library, services, settings and undo history as text:
 * every media file name is a random id, so a name that does not appear in it is not used anywhere.
 * Only names the app itself made are considered, and new files are kept.
 */
export function unusedMedia(files: readonly MediaFileInfo[], inUse: string, nowMs: number): MediaFileInfo[] {
  return files.filter((f) => isMediaName(f.name) && nowMs - f.modifiedMs >= KEEP_NEW_MEDIA_MS && !inUse.includes(f.name));
}
