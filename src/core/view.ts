import { flattenFrames } from './presenter';
import type { Cursor, PresenterState } from './presenter';
import type {
  LyricsView,
  OperatorView,
  OutlineItem,
  SetlistItem,
  SlideView,
  SongLookup
} from './types';

function frameToLyrics(
  frame: Cursor | undefined,
  setlist: readonly SetlistItem[],
  lookup: SongLookup
): LyricsView | null {
  if (!frame) return null;
  const item = setlist[frame.itemIndex];
  const song = item ? lookup(item.songId) : undefined;
  const section = song?.sections[frame.sectionIndex];
  const slide = section?.slides[frame.slideIndex];
  if (!song || !section || !slide) return null;
  return {
    songTitle: song.title,
    sectionLabel: section.label,
    lines: slide.lines,
    slideNumber: frame.slideIndex + 1,
    slideCount: section.slides.length
  };
}

function sameFrame(a: Cursor, b: Cursor): boolean {
  return a.itemIndex === b.itemIndex && a.sectionIndex === b.sectionIndex && a.slideIndex === b.slideIndex;
}

/** What the projector should show. This is all the projector window ever receives. */
export function buildProjectorView(
  state: PresenterState,
  setlist: readonly SetlistItem[],
  lookup: SongLookup
): SlideView {
  if (state.mode === 'blank') return { kind: 'blank' };
  if (state.mode === 'logo') return { kind: 'logo' };
  const frames = flattenFrames(setlist, lookup);
  const frame = frames.find((f) => sameFrame(f, state.cursor));
  const lyrics = frameToLyrics(frame, setlist, lookup);
  return lyrics ? { kind: 'lyrics', ...lyrics } : { kind: 'logo' };
}

/** What the operator window and the phone remote show. */
export function buildOperatorView(
  state: PresenterState,
  setlist: readonly SetlistItem[],
  lookup: SongLookup
): OperatorView {
  const frames = flattenFrames(setlist, lookup);
  const idx = frames.findIndex((f) => sameFrame(f, state.cursor));
  const currentFrame = idx >= 0 ? frames[idx] : undefined;
  const nextFrame = idx >= 0 ? frames[idx + 1] : frames[0];

  const outline: OutlineItem[] = [];
  setlist.forEach((item, itemIndex) => {
    const song = lookup(item.songId);
    if (!song) return;
    const itemActive = currentFrame?.itemIndex === itemIndex;
    outline.push({
      itemId: item.id,
      itemIndex,
      songId: item.songId,
      title: song.title,
      active: itemActive,
      sections: song.sections.map((section, index) => ({
        index,
        label: section.label,
        active: itemActive && currentFrame?.sectionIndex === index
      }))
    });
  });

  return {
    mode: state.mode,
    current: frameToLyrics(currentFrame, setlist, lookup),
    next: frameToLyrics(nextFrame, setlist, lookup),
    outline
  };
}
