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
}

export type SongLookup = (songId: string) => Song | undefined;

// ---- What the screens show ----

export interface LyricsView {
  readonly songTitle: string;
  readonly sectionLabel: string;
  readonly lines: readonly string[];
  readonly slideNumber: number;
  readonly slideCount: number;
}

export type SlideView =
  | { readonly kind: 'logo' }
  | { readonly kind: 'blank' }
  | ({ readonly kind: 'lyrics' } & LyricsView);

export type DisplayMode = 'live' | 'blank' | 'logo';

export interface OutlineSection {
  readonly index: number;
  readonly label: string;
  readonly active: boolean;
}

export interface OutlineItem {
  readonly itemId: string;
  readonly itemIndex: number;
  readonly songId: string;
  readonly title: string;
  readonly active: boolean;
  readonly sections: readonly OutlineSection[];
}

export interface OperatorView {
  readonly mode: DisplayMode;
  readonly current: LyricsView | null;
  readonly next: LyricsView | null;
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
  readonly primary: boolean;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface ProjectorStatus {
  readonly open: boolean;
  readonly displayId: number | null;
  /** True when the projector should be showing but its screen is unplugged. */
  readonly waitingForScreen: boolean;
}

export interface RemoteInfo {
  readonly running: boolean;
  readonly url: string | null;
}

export interface AppSnapshot {
  readonly songs: readonly SongSummary[];
  readonly operator: OperatorView;
  readonly displays: readonly DisplayInfo[];
  readonly projector: ProjectorStatus;
  readonly remote: RemoteInfo;
  /** Short, human message about the last problem (for example a failed import), or null. */
  readonly notice: string | null;
}
