import type { ImportedSlide } from '../core/types';
import type { PptxDeck } from './pptx';

/** A picture covering this much of the slide or more is treated as the slide itself and fills the screen. */
const FILL_AT = 0.6;
/** Smaller pictures than this are logos and icons and are left out. */
const ILLUSTRATION_AT = 0.12;
const MAX_PICTURES = 100;

export interface PptxImport {
  readonly slides: ImportedSlide[];
  /** Slides with nothing to show (no words, no usable picture). */
  readonly empty: number;
  /** Pictures that could not be used (for example vector graphics), so their slides are shown without them. */
  readonly pictureProblems: number;
}

/**
 * Turns a read presentation into slides for the setlist. A slide whose picture covers most of it becomes a full-screen
 * picture (its words are dropped, since they are normally in the picture). Otherwise the words are kept, with a large
 * picture above them if there is one. `saveImage` stores a picture and returns its file name, or null if it cannot be used.
 */
export function slidesFromPptx(deck: PptxDeck, saveImage: (data: Buffer) => string | null): PptxImport {
  const saved = new Map<string, string | null>();
  let stored = 0;
  let pictureProblems = 0;
  const useImage = (path: string): string | null => {
    if (saved.has(path)) return saved.get(path) ?? null;
    let file: string | null = null;
    const data = stored < MAX_PICTURES ? deck.picture(path) : null;
    if (data) {
      file = saveImage(data);
      if (file) stored++;
    }
    if (!file) pictureProblems++;
    saved.set(path, file);
    return file;
  };

  const slides: ImportedSlide[] = [];
  let empty = 0;
  for (const s of deck.slides) {
    const biggest = [...s.pictures].sort((a, b) => b.cover - a.cover)[0];
    const image = biggest && biggest.cover >= ILLUSTRATION_AT ? useImage(biggest.path) : null;
    if (image && biggest && biggest.cover >= FILL_AT) {
      slides.push({ lines: [], image, fill: true });
    } else if (s.lines.length > 0 || image) {
      slides.push({ lines: s.lines, image, fill: false });
    } else {
      empty++;
    }
  }
  return { slides, empty, pictureProblems };
}
