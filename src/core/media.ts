/** File names inside the app's media folder: random lower-case names with a known extension. */
const MEDIA_NAME = /^[a-z0-9-]+\.(png|jpg|mp4|webm)$/;

export function isMediaName(name: string): boolean {
  return MEDIA_NAME.test(name);
}

export function isVideoName(name: string): boolean {
  return /\.(mp4|webm)$/.test(name);
}

/** Video files people can import. A .m4v is the same format as .mp4 and is saved as .mp4. */
export const VIDEO_EXTENSIONS: readonly string[] = ['mp4', 'webm', 'm4v'];
export const IMAGE_EXTENSIONS: readonly string[] = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'];

export const MAX_VIDEO_BYTES = 500 * 1024 * 1024;
