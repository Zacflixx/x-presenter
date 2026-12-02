import { describe, expect, it } from 'vitest';
import { isAudioName, isMediaName, isPictureName, isVideoName } from './media';
import { cleanProp, MAX_PROPS, POSITIONS, SAMPLE_PROPS } from './props';
import type { Prop } from './types';

const picture = (name: string): boolean => isPictureName(name);
const base: Prop = { id: 'x', kind: 'text', name: '', title: 'Pastor Sam', subtitle: 'Welcome', image: null, position: 'bottom-left', size: 40 };

describe('media file names', () => {
  it('tells pictures, videos and audio apart, and refuses anything else', () => {
    expect(isPictureName('a-1.png')).toBe(true);
    expect(isPictureName('a-1.jpg')).toBe(true);
    expect(isPictureName('a-1.mp3')).toBe(false);
    expect(isPictureName('a-1.webm')).toBe(false);
    expect(isVideoName('a-1.mp4')).toBe(true);
    expect(isVideoName('a-1.wav')).toBe(false);
    for (const ext of ['mp3', 'wav', 'ogg', 'm4a', 'flac']) {
      expect(isAudioName(`track-1.${ext}`), ext).toBe(true);
      expect(isMediaName(`track-1.${ext}`), ext).toBe(true);
      expect(isPictureName(`track-1.${ext}`), ext).toBe(false);
    }
    for (const bad of ['../x.mp3', 'x.exe', 'x.MP3', 'a b.mp3', 'x/y.wav', 'x.mp3.exe', '']) {
      expect(isAudioName(bad), bad).toBe(false);
      expect(isMediaName(bad), bad).toBe(false);
    }
  });
});

describe('cleanProp', () => {
  it('tidies a name bar', () => {
    const p = cleanProp({ ...base, name: '  Speaker  ', title: '  Pastor Sam  ' }, 'id1', picture);
    expect(p).toMatchObject({ id: 'id1', kind: 'text', name: 'Speaker', title: 'Pastor Sam', subtitle: 'Welcome', image: null, size: 40 });
  });
  it('names a prop after its words when no name is given, and limits long text', () => {
    expect(cleanProp({ ...base, name: '' }, 'i', picture)?.name).toBe('Pastor Sam');
    expect(cleanProp({ ...base, title: 'x'.repeat(500) }, 'i', picture)?.title).toHaveLength(120);
  });
  it('needs words for a name bar and a picture for a logo', () => {
    expect(cleanProp({ ...base, title: ' ', subtitle: '' }, 'i', picture)).toBeNull();
    expect(cleanProp({ ...base, kind: 'logo', image: null }, 'i', picture)).toBeNull();
    expect(cleanProp({ ...base, kind: 'logo', image: 'x.mp3' }, 'i', picture)).toBeNull();
    const logo = cleanProp({ ...base, kind: 'logo', title: 'ignored', image: 'logo-1.png' }, 'i', picture);
    expect(logo).toMatchObject({ kind: 'logo', image: 'logo-1.png', title: '', subtitle: '', name: 'Logo' });
  });
  it('keeps the position valid and the size between 5 and 60', () => {
    expect(cleanProp({ ...base, position: 'nowhere' as never }, 'i', picture)?.position).toBe('bottom-left');
    for (const position of POSITIONS) expect(cleanProp({ ...base, position }, 'i', picture)?.position).toBe(position);
    expect(cleanProp({ ...base, size: 1 }, 'i', picture)?.size).toBe(5);
    expect(cleanProp({ ...base, size: 500 }, 'i', picture)?.size).toBe(60);
    expect(cleanProp({ ...base, size: Number.NaN }, 'i', picture)?.size).toBe(30);
    expect(cleanProp({ ...base, kind: 'banner' as never }, 'i', picture)).toBeNull();
  });
  it('ships a valid sample prop', () => {
    for (const p of SAMPLE_PROPS) expect(cleanProp(p, p.id, picture)).not.toBeNull();
    expect(MAX_PROPS).toBeGreaterThan(SAMPLE_PROPS.length);
  });
});
