// Shared types. Pure TypeScript: no Electron or React imports anywhere in src/core.

export type SectionKind =
  | 'verse'
  | 'chorus'
  | 'prechorus'
  | 'bridge'
  | 'tag'
  | 'intro'
  | 'outro'
  | 'other';

export interface Slide {
  readonly lines: readonly string[];
}

export interface Section {
  readonly id: string;
  readonly label: string;
  readonly kind: SectionKind;
  readonly slides: readonly Slide[];
}

export interface Song {
  readonly id: string;
  readonly title: string;
  readonly author: string | null;
  readonly key: string | null;
  readonly source: string;
  readonly sections: readonly Section[];
}

export type SongFormat = 'plain' | 'chordpro';

export interface ParsedSong {
  readonly title: string;
  readonly author: string | null;
  readonly key: string | null;
  readonly format: SongFormat;
  readonly sections: readonly Section[];
}

export interface SetlistItem {
  readonly id: string;
  readonly songId: string;
  /** Operator-only note, for example "Hold on the chorus, then verse 4". */
  readonly cue?: string;
}

export type SongLookup = (songId: string) => Song | undefined;

// ---- What the screens show ----

export interface LyricsView {
  readonly songTitle: string;
  readonly sectionLabel: string;
  readonly sectionKind: SectionKind;
  readonly lines: readonly string[];
  /** Position within the section. */
  readonly slideNumber: number;
  readonly slideCount: number;
  /** Position within the whole song (1-based). */
  readonly songSlideNumber: number;
  readonly songSlideCount: number;
}

export type SlideView =
  | { readonly kind: 'logo' }
  | { readonly kind: 'blank' }
  /** Background only, no text. */
  | { readonly kind: 'clear' }
  | ({ readonly kind: 'lyrics' } & LyricsView);

/** live = lyrics, blank = black, logo = welcome slide, clear = background with no text. */
export type DisplayMode = 'live' | 'blank' | 'logo' | 'clear';

export interface OutlineSection {
  readonly index: number;
  readonly label: string;
  /** Short chip text such as V2, C, B. */
  readonly short: string;
  readonly kind: SectionKind;
  readonly active: boolean;
  /** Index of the section's first slide within the song (0-based). */
  readonly firstSlide: number;
}

export interface OutlineItem {
  readonly itemId: string;
  readonly itemIndex: number;
  readonly songId: string;
  readonly title: string;
  readonly key: string | null;
  readonly slideCount: number;
  readonly cue: string | null;
  readonly active: boolean;
  readonly sections: readonly OutlineSection[];
}

export interface GridSlide {
  /** Index within the song (0-based). */
  readonly index: number;
  readonly sectionIndex: number;
  readonly slideIndex: number;
  readonly sectionLabel: string;
  readonly short: string;
  readonly kind: SectionKind;
  readonly lines: readonly string[];
  readonly current: boolean;
  readonly next: boolean;
}

/** The song that is currently selected, with every slide, for the slide grid and ribbon. */
export interface SongOverview {
  readonly itemId: string;
  readonly itemIndex: number;
  readonly itemCount: number;
  readonly title: string;
  readonly key: string | null;
  readonly author: string | null;
  readonly cue: string | null;
  readonly slides: readonly GridSlide[];
  readonly sections: readonly OutlineSection[];
  readonly currentSlide: number;
}

export interface UpcomingView {
  readonly sectionLabel: string;
  readonly songTitle: string;
  readonly songSlideNumber: number;
}

export interface OperatorView {
  readonly mode: DisplayMode;
  readonly current: LyricsView | null;
  readonly next: LyricsView | null;
  /** The two slides after `next`. */
  readonly upcoming: readonly UpcomingView[];
  readonly song: SongOverview | null;
  readonly outline: readonly OutlineItem[];
}

export interface SongSummary {
  readonly id: string;
  readonly title: string;
  readonly author: string | null;
  readonly sectionCount: number;
}

// ---- Window / device information (filled in by the main process) ----

export interface DisplayInfo {
  readonly id: number;
  readonly label: string;
  /** Monitor name from Windows, for example "Epson EB-1080", or "Display 2" if unknown. */
  readonly name: string;
  readonly primary: boolean;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface ProjectorStatus {
  readonly open: boolean;
  readonly displayId: number | null;
  /** True when the chosen screen is missing, so the projector is showing in a normal window instead. */
  readonly waitingForScreen: boolean;
}

export interface RemoteInfo {
  readonly running: boolean;
  readonly url: string | null;
}

export interface AppSnapshot {
  readonly serviceTitle: string;
  readonly songs: readonly SongSummary[];
  readonly operator: OperatorView;
  readonly displays: readonly DisplayInfo[];
  readonly projector: ProjectorStatus;
  readonly remote: RemoteInfo;
  /** Short, human message about the last problem (for example a failed import), or null. */
  readonly notice: string | null;
}
