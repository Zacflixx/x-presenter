import { shortLabel } from './labels';
import { flattenFrames } from './presenter';
import type { Cursor, PresenterState } from './presenter';
import type {
  GridSlide,
  LyricsView,
  OperatorView,
  OutlineItem,
  OutlineSection,
  SetlistItem,
  SlideView,
  Song,
  SongOverview,
  SongLookup,
  UpcomingView
} from './types';

function slideTotal(song: Song): number {
  return song.sections.reduce((n, s) => n + s.slides.length, 0);
}

/** Index of a slide within the whole song (0-based). */
function songSlideIndex(song: Song, sectionIndex: number, slideIndex: number): number {
  let n = 0;
  for (let i = 0; i < sectionIndex; i++) n += song.sections[i]?.slides.length ?? 0;
  return n + slideIndex;
}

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
    sectionKind: section.kind,
    lines: slide.lines,
    slideNumber: frame.slideIndex + 1,
    slideCount: section.slides.length,
    songSlideNumber: songSlideIndex(song, frame.sectionIndex, frame.slideIndex) + 1,
    songSlideCount: slideTotal(song)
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
  if (state.mode === 'clear') return { kind: 'clear' };
  const frames = flattenFrames(setlist, lookup);
  const frame = frames.find((f) => sameFrame(f, state.cursor));
  const lyrics = frameToLyrics(frame, setlist, lookup);
  return lyrics ? { kind: 'lyrics', ...lyrics } : { kind: 'logo' };
}

/** What the projector shows right now, worked out from the operator view (for the live preview). */
export function operatorToSlideView(view: OperatorView): SlideView {
  if (view.mode === 'blank') return { kind: 'blank' };
  if (view.mode === 'clear') return { kind: 'clear' };
  if (view.mode === 'logo' || !view.current) return { kind: 'logo' };
  return { kind: 'lyrics', ...view.current };
}

/** A lyrics slide as a SlideView, or null. Used for the "next" preview. */
export function lyricsToSlideView(lyrics: LyricsView | null): SlideView | null {
  return lyrics ? { kind: 'lyrics', ...lyrics } : null;
}

function sectionChips(song: Song, active: Cursor | undefined, itemIndex: number): OutlineSection[] {
  let first = 0;
  return song.sections.map((section, index) => {
    const chip: OutlineSection = {
      index,
      label: section.label,
      short: shortLabel(section.label, section.kind),
      kind: section.kind,
      active: active?.itemIndex === itemIndex && active.sectionIndex === index,
      firstSlide: first
    };
    first += section.slides.length;
    return chip;
  });
}

function overview(
  song: Song,
  item: SetlistItem,
  itemIndex: number,
  itemCount: number,
  current: Cursor | undefined,
  next: Cursor | undefined
): SongOverview {
  const slides: GridSlide[] = [];
  song.sections.forEach((section, sectionIndex) => {
    section.slides.forEach((slide, slideIndex) => {
      const here: Cursor = { itemIndex, sectionIndex, slideIndex };
      slides.push({
        index: slides.length,
        sectionIndex,
        slideIndex,
        sectionLabel: section.label,
        short: shortLabel(section.label, section.kind),
        kind: section.kind,
        lines: slide.lines,
        current: current !== undefined && sameFrame(here, current),
        next: next !== undefined && sameFrame(here, next)
      });
    });
  });
  return {
    itemId: item.id,
    itemIndex,
    itemCount,
    title: song.title,
    key: song.key,
    author: song.author,
    cue: item.cue ?? null,
    slides,
    sections: sectionChips(song, current, itemIndex),
    currentSlide: Math.max(0, slides.findIndex((s) => s.current))
  };
}

function upcomingOf(frame: Cursor | undefined, setlist: readonly SetlistItem[], lookup: SongLookup): UpcomingView | null {
  const lyrics = frameToLyrics(frame, setlist, lookup);
  return lyrics
    ? { sectionLabel: lyrics.sectionLabel, songTitle: lyrics.songTitle, songSlideNumber: lyrics.songSlideNumber }
    : null;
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
  const upcoming = [1, 2]
    .map((n) => upcomingOf(idx >= 0 ? frames[idx + 1 + n] : frames[n], setlist, lookup))
    .filter((u): u is UpcomingView => u !== null);

  const outline: OutlineItem[] = [];
  let songView: SongOverview | null = null;
  const selectedItem = currentFrame?.itemIndex ?? (setlist.length > 0 ? 0 : -1);

  setlist.forEach((item, itemIndex) => {
    const song = lookup(item.songId);
    if (!song) return;
    outline.push({
      itemId: item.id,
      itemIndex,
      songId: item.songId,
      title: song.title,
      key: song.key,
      slideCount: slideTotal(song),
      cue: item.cue ?? null,
      active: currentFrame?.itemIndex === itemIndex,
      sections: sectionChips(song, currentFrame, itemIndex)
    });
    if (itemIndex === selectedItem) {
      songView = overview(song, item, itemIndex, setlist.length, currentFrame, nextFrame);
    }
  });

  return {
    mode: state.mode,
    current: frameToLyrics(currentFrame, setlist, lookup),
    next: frameToLyrics(nextFrame, setlist, lookup),
    upcoming,
    song: songView,
    outline
  };
}
