import { DEFAULT_WELCOME, welcomeLines } from './decks';
import type { StageCueView } from './cues';
import { creditLine } from './licence';
import { shortLabel } from './labels';
import { formatCountdown } from './timers';
import { flattenFrames } from './presenter';
import type { Cursor, PresenterState } from './presenter';
import { DEFAULT_BACKGROUND, styleFor } from './style';
import type {
  Background,
  ClockState,
  GridSlide,
  LyricsView,
  OperatorView,
  OutlineItem,
  OutlineSection,
  PreServiceThumb,
  Prop,
  PropView,
  SetlistItem,
  SlideView,
  Song,
  SongLookup,
  SongOverview,
  StageStyle,
  StageView,
  UpcomingView,
  Welcome
} from './types';

/** Settings that affect how slides look. */
export interface ViewExtras {
  readonly welcome: Welcome;
  readonly defaultBackground: Background;
  /** Seconds left on each countdown, by item id. */
  readonly timers: Readonly<Record<string, number>>;
  /** A quick message shown over the slides, or null. */
  readonly message: string | null;
  /** The shared screen or window, or null when nothing is being shared. */
  readonly share: { readonly name: string; readonly audio: boolean } | null;
  /** A prop shown over the slides (a name bar or a logo), or null. */
  readonly prop: PropView | null;
  /** Show a credit line on the first slide of each song. */
  readonly showCredit?: boolean;
}

export const DEFAULT_EXTRAS: ViewExtras = { welcome: DEFAULT_WELCOME, defaultBackground: DEFAULT_BACKGROUND, timers: {}, message: null, share: null, prop: null };

/** The lines of a slide. A countdown slide shows the time left on its first line. */
function linesOf(slide: { lines: readonly string[]; timer?: boolean }, item: SetlistItem, extras: ViewExtras): readonly string[] {
  if (!slide.timer) return slide.lines;
  const fallback = item.kind === 'countdown' ? item.minutes * 60 : 0;
  return [formatCountdown(extras.timers[item.id] ?? fallback), ...slide.lines.slice(1)];
}

function slideTotal(song: Song): number {
  return song.sections.reduce((n, s) => n + s.slides.length, 0);
}

/** Index of a slide within the whole song (0-based). */
function songSlideIndex(song: Song, sectionIndex: number, slideIndex: number): number {
  let n = 0;
  for (let i = 0; i < sectionIndex; i++) n += song.sections[i]?.slides.length ?? 0;
  return n + slideIndex;
}

function styleOf(song: Song | undefined, extras: ViewExtras): StageStyle {
  return styleFor(song?.background ?? extras.defaultBackground);
}

function frameToLyrics(
  frame: Cursor | undefined,
  setlist: readonly SetlistItem[],
  lookup: SongLookup,
  extras: ViewExtras
): LyricsView | null {
  if (!frame) return null;
  const item = setlist[frame.itemIndex];
  const song = item ? lookup(item) : undefined;
  const section = song?.sections[frame.sectionIndex];
  const slide = section?.slides[frame.slideIndex];
  if (!song || !section || !slide) return null;
  return {
    songTitle: song.title,
    sectionLabel: section.label,
    sectionKind: section.kind,
    lines: linesOf(slide, item, extras),
    chords: slide.chords ?? null,
    image: slide.image ?? null,
    style: styleOf(song, extras),
    slideNumber: frame.slideIndex + 1,
    slideCount: section.slides.length,
    songSlideNumber: songSlideIndex(song, frame.sectionIndex, frame.slideIndex) + 1,
    songSlideCount: slideTotal(song),
    ...(slide.fill ? { fill: true } : {}),
    credit:
      extras.showCredit === true && item?.kind === 'song' && songSlideIndex(song, frame.sectionIndex, frame.slideIndex) === 0
        ? creditLine({ author: song.author, ccli: song.ccli ?? null, copyright: song.copyright ?? null })
        : null
  };
}

function sameFrame(a: Cursor, b: Cursor): boolean {
  return a.itemIndex === b.itemIndex && a.sectionIndex === b.sectionIndex && a.slideIndex === b.slideIndex;
}

/** What the projector should show. This is all the projector window ever receives. */
export function buildProjectorView(
  state: PresenterState,
  setlist: readonly SetlistItem[],
  lookup: SongLookup,
  extras: ViewExtras = DEFAULT_EXTRAS
): SlideView {
  if (state.mode === 'blank') return { kind: 'blank' };
  // Blank, logo and clear always win over a share. If nothing is being shared, the mode falls through to the slide.
  if (state.mode === 'share' && extras.share) return { kind: 'share', name: extras.share.name, audio: extras.share.audio };
  const frames = flattenFrames(setlist, lookup);
  const frame = frames.find((f) => sameFrame(f, state.cursor));
  const lyrics = frameToLyrics(frame, setlist, lookup, extras);

  if (state.mode === 'logo') {
    return {
      kind: 'logo',
      lines: welcomeLines(extras.welcome),
      image: extras.welcome.image,
      style: styleFor(extras.defaultBackground),
      message: extras.message,
      prop: extras.prop
    };
  }
  if (state.mode === 'clear') {
    // Clear keeps the background of the slide that was showing.
    return { kind: 'clear', style: lyrics?.style ?? styleFor(extras.defaultBackground), message: extras.message, prop: extras.prop };
  }
  if (lyrics) return { kind: 'lyrics', message: extras.message, prop: extras.prop, ...lyrics };
  return {
    kind: 'logo',
    lines: welcomeLines(extras.welcome),
    image: extras.welcome.image,
    style: styleFor(extras.defaultBackground),
    message: extras.message,
      prop: extras.prop
  };
}

/** A lyrics slide as a SlideView, or null. Used for the "next" preview. */
export function lyricsToSlideView(lyrics: LyricsView | null): SlideView | null {
  return lyrics ? { kind: 'lyrics', message: null, prop: null, ...lyrics } : null;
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
  next: Cursor | undefined,
  extras: ViewExtras
): SongOverview {
  const slides: GridSlide[] = [];
  // The song's own text, so a slide can be edited in place. Only songs from the library can be.
  const sourceLines = item.kind === 'song' ? song.source.split(/\r?\n/) : [];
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
        lines: linesOf(slide, item, extras),
        raw: item.kind === 'song' && slide.src ? slide.src.map((i) => sourceLines[i] ?? '').join('\n') : null,
        ...(slide.fill ? { fill: true } : {}),
        image: slide.image ?? null,
        style: styleOf(song, extras),
        current: current !== undefined && sameFrame(here, current),
        next: next !== undefined && sameFrame(here, next)
      });
    });
  });
  return {
    itemId: item.id,
    itemIndex,
    itemCount,
    itemKind: item.kind,
    title: song.title,
    key: song.key,
    author: song.author,
    cue: item.cue ?? null,
    customOrder: item.kind === 'song' && item.order !== undefined,
    songId: item.kind === 'song' ? item.songId : null,
    hasChords: song.sections.some((s) => s.slides.some((slide) => slide.chords !== undefined)),
    slides,
    sections: sectionChips(song, current, itemIndex),
    currentSlide: Math.max(0, slides.findIndex((s) => s.current))
  };
}

function upcomingOf(
  frame: Cursor | undefined,
  setlist: readonly SetlistItem[],
  lookup: SongLookup,
  extras: ViewExtras
): UpcomingView | null {
  const lyrics = frameToLyrics(frame, setlist, lookup, extras);
  return lyrics
    ? { sectionLabel: lyrics.sectionLabel, songTitle: lyrics.songTitle, songSlideNumber: lyrics.songSlideNumber }
    : null;
}

/** The items before the first song, one thumbnail each. Empty if the first item is a song. */
function preServiceOf(setlist: readonly SetlistItem[], lookup: SongLookup, extras: ViewExtras, current: Cursor | undefined): PreServiceThumb[] {
  const firstSong = setlist.findIndex((i) => i.kind === 'song');
  const end = firstSong === -1 ? setlist.length : firstSong;
  const thumbs: PreServiceThumb[] = [];
  for (let itemIndex = 0; itemIndex < end && thumbs.length < 8; itemIndex++) {
    const item = setlist[itemIndex];
    const song = item ? lookup(item) : undefined;
    const view = frameToLyrics({ itemIndex, sectionIndex: 0, slideIndex: 0 }, setlist, lookup, extras);
    if (!item || !song || !view) continue;
    thumbs.push({ itemId: item.id, itemIndex, itemKind: item.kind, title: song.title, slideCount: slideTotal(song), active: current?.itemIndex === itemIndex, view });
  }
  return thumbs;
}

/** What the operator window and the phone remote show. */
export function buildOperatorView(
  state: PresenterState,
  setlist: readonly SetlistItem[],
  lookup: SongLookup,
  extras: ViewExtras = DEFAULT_EXTRAS
): OperatorView {
  const frames = flattenFrames(setlist, lookup);
  const idx = frames.findIndex((f) => sameFrame(f, state.cursor));
  const currentFrame = idx >= 0 ? frames[idx] : undefined;
  const nextFrame = idx >= 0 ? frames[idx + 1] : frames[0];
  const upcoming = [1, 2]
    .map((n) => upcomingOf(idx >= 0 ? frames[idx + 1 + n] : frames[n], setlist, lookup, extras))
    .filter((u): u is UpcomingView => u !== null);

  const outline: OutlineItem[] = [];
  let songView: SongOverview | null = null;
  const selectedItem = currentFrame?.itemIndex ?? (setlist.length > 0 ? 0 : -1);

  setlist.forEach((item, itemIndex) => {
    const song = lookup(item);
    if (!song) return;
    outline.push({
      itemId: item.id,
      itemIndex,
      itemKind: item.kind,
      songId: item.kind === 'song' ? item.songId : null,
      title: song.title,
      key: song.key,
      slideCount: slideTotal(song),
      cue: item.cue ?? null,
      minutes: item.kind === 'countdown' ? item.minutes : null,
      active: currentFrame?.itemIndex === itemIndex,
      sections: sectionChips(song, currentFrame, itemIndex)
    });
    if (itemIndex === selectedItem) {
      songView = overview(song, item, itemIndex, setlist.length, currentFrame, nextFrame, extras);
    }
  });

  return {
    mode: state.mode,
    screen: buildProjectorView(state, setlist, lookup, extras),
    current: frameToLyrics(currentFrame, setlist, lookup, extras),
    next: frameToLyrics(nextFrame, setlist, lookup, extras),
    upcoming,
    song: songView,
    preService: preServiceOf(setlist, lookup, extras, currentFrame),
    outline
  };
}

/** What the band and singers see: the current slide big, and what comes next. */
export function buildStageView(view: OperatorView, clock: ClockState, showChords = false, cue: StageCueView | null = null): StageView {
  return {
    cue,
    clock,
    mode: view.mode,
    songTitle: view.current?.songTitle ?? null,
    sectionLabel: view.current?.sectionLabel ?? null,
    lines: view.current?.lines ?? [],
    chords: showChords ? (view.current?.chords ?? null) : null,
    nextLabel: view.next ? `${view.next.sectionLabel} · ${view.next.songTitle}` : null,
    nextLines: view.next?.lines ?? [],
    nextChords: showChords ? (view.next?.chords ?? null) : null
  };
}



/** The part of a prop the screen needs. */
export function propViewOf(prop: Prop): PropView {
  return { kind: prop.kind, title: prop.title, subtitle: prop.subtitle, image: prop.image, position: prop.position, size: prop.size };
}
