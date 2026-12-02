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
  /** Picture shown above the text (used by the welcome slide). File name in the media folder. */
  readonly image?: string | null;
}

export interface Section {
  readonly id: string;
  readonly label: string;
  readonly kind: SectionKind;
  readonly slides: readonly Slide[];
}

// ---- Backgrounds ----

export type Background =
  | { readonly kind: 'color'; readonly color: string }
  | { readonly kind: 'gradient'; readonly from: string; readonly to: string; readonly angle: number }
  /** `maxLuminance` is the brightest area of the picture (0 to 1), measured when it was imported. */
  | { readonly kind: 'image'; readonly file: string; readonly maxLuminance: number };

/** Everything the screen needs to draw a background and keep the text readable. */
export interface StageStyle {
  /** CSS background value for a colour or gradient (also the fallback under a picture). */
  readonly base: string;
  /** Picture file name in the media folder, or null. */
  readonly image: string | null;
  /** Black overlay strength, 0 to 1. Added automatically so the text always passes WCAG AA. */
  readonly overlay: number;
  readonly textColor: string;
  /** Contrast ratio between the text and the brightest part of the background. */
  readonly contrast: number;
}

/** A picture copied into the app's media folder. */
export interface MediaRef {
  readonly file: string;
  readonly maxLuminance: number;
}

export interface Welcome {
  readonly text: string;
  readonly image: string | null;
}

// ---- Songs and other service items ----

export type ItemKind = 'song' | 'notice' | 'reading' | 'welcome' | 'closing';

/**
 * Anything with slides. A real song, or a deck made on the fly from a notice,
 * reading, welcome or closing item.
 */
export interface Song {
  readonly id: string;
  readonly title: string;
  readonly author: string | null;
  readonly key: string | null;
  readonly source: string;
  readonly sections: readonly Section[];
  readonly background?: Background;
  readonly itemKind?: ItemKind;
}

export type SongFormat = 'plain' | 'chordpro';

export interface ParsedSong {
  readonly title: string;
  readonly author: string | null;
  readonly key: string | null;
  readonly format: SongFormat;
  readonly sections: readonly Section[];
}

export interface SetlistItemBase {
  readonly id: string;
  /** Operator-only note, for example "Hold on the chorus, then verse 4". */
  readonly cue?: string;
  /** Overrides the song's own background and the default. */
  readonly background?: Background;
}

export type SetlistItem = SetlistItemBase &
  (
    | { readonly kind: 'song'; readonly songId: string }
    | { readonly kind: 'notice'; readonly title: string; readonly body: string }
    | { readonly kind: 'reading'; readonly reference: string; readonly text: string }
    | { readonly kind: 'welcome' }
    | { readonly kind: 'closing'; readonly text: string }
  );

/** The content part of a non-song item, as typed in the editor. */
export type ItemDraft =
  | { readonly kind: 'notice'; readonly title: string; readonly body: string }
  | { readonly kind: 'reading'; readonly reference: string; readonly text: string }
  | { readonly kind: 'welcome' }
  | { readonly kind: 'closing'; readonly text: string };

/** Finds the slides for a setlist item, or undefined if its song was deleted. */
export type SongLookup = (item: SetlistItem) => Song | undefined;

// ---- What the screens show ----

export interface LyricsView {
  readonly songTitle: string;
  readonly sectionLabel: string;
  readonly sectionKind: SectionKind;
  readonly lines: readonly string[];
  readonly image: string | null;
  readonly style: StageStyle;
  /** Position within the section. */
  readonly slideNumber: number;
  readonly slideCount: number;
  /** Position within the whole song (1-based). */
  readonly songSlideNumber: number;
  readonly songSlideCount: number;
}

export type SlideView =
  | {
      readonly kind: 'logo';
      readonly lines: readonly string[];
      readonly image: string | null;
      readonly style: StageStyle;
    }
  | { readonly kind: 'blank' }
  /** Background only, no text. */
  | { readonly kind: 'clear'; readonly style: StageStyle }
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
  readonly itemKind: ItemKind;
  readonly songId: string | null;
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

/** The item that is currently selected, with every slide, for the slide grid and ribbon. */
export interface SongOverview {
  readonly itemId: string;
  readonly itemIndex: number;
  readonly itemCount: number;
  readonly itemKind: ItemKind;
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
  /** What is on the projector right now (the same picture the projector draws). */
  readonly screen: SlideView;
  readonly current: LyricsView | null;
  readonly next: LyricsView | null;
  /** The two slides after `next`. */
  readonly upcoming: readonly UpcomingView[];
  readonly song: SongOverview | null;
  readonly outline: readonly OutlineItem[];
}

/** What the optional stage display (for the band and singers) shows. */
export interface StageView {
  readonly mode: DisplayMode;
  readonly songTitle: string | null;
  readonly sectionLabel: string | null;
  readonly lines: readonly string[];
  readonly nextLabel: string | null;
  readonly nextLines: readonly string[];
}

export interface SongSummary {
  readonly id: string;
  readonly title: string;
  readonly author: string | null;
  readonly sectionCount: number;
}

// ---- Saved services ----

export interface ServiceSummary {
  readonly id: string;
  readonly title: string;
  /** YYYY-MM-DD */
  readonly date: string;
  readonly itemCount: number;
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
  /** True when the chosen screen is missing, so the window is showing in a normal window instead. */
  readonly waitingForScreen: boolean;
}

export interface RemoteInfo {
  readonly running: boolean;
  readonly url: string | null;
}

export interface AppSettings {
  readonly welcome: Welcome;
  readonly defaultBackground: Background;
}

export interface AppSnapshot {
  readonly serviceTitle: string;
  readonly currentServiceId: string;
  readonly services: readonly ServiceSummary[];
  readonly songs: readonly SongSummary[];
  readonly operator: OperatorView;
  readonly settings: AppSettings;
  readonly displays: readonly DisplayInfo[];
  readonly projector: ProjectorStatus;
  readonly stage: ProjectorStatus;
  readonly remote: RemoteInfo;
  /** Short, human message about the last problem (for example a failed import), or null. */
  readonly notice: string | null;
}
