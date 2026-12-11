import { describe, expect, it } from 'vitest';
import { KEEP_NEW_MEDIA_MS, unusedMedia } from './media';

const NOW = Date.UTC(2026, 11, 11, 12, 0, 0);
const OLD = NOW - KEEP_NEW_MEDIA_MS - 1000;

describe('unusedMedia', () => {
  it('finds old files that nothing names, and keeps used, new and unknown files', () => {
    const files = [
      { name: 'aaaa-1111.jpg', bytes: 100, modifiedMs: OLD }, // used
      { name: 'bbbb-2222.png', bytes: 200, modifiedMs: OLD }, // unused
      { name: 'cccc-3333.mp3', bytes: 300, modifiedMs: NOW - 1000 }, // unused but new
      { name: 'Holiday Photo.JPG', bytes: 400, modifiedMs: OLD }, // not a name the app makes
      { name: 'dddd-4444.mp4', bytes: 500, modifiedMs: OLD } // unused
    ];
    const inUse = JSON.stringify({ settings: { defaultBackground: { kind: 'image', file: 'aaaa-1111.jpg' } } });
    expect(unusedMedia(files, inUse, NOW).map((f) => f.name)).toEqual(['bbbb-2222.png', 'dddd-4444.mp4']);
  });
});
