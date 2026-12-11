// Shared types. Pure TypeScript: no Electron or React imports anywhere in src/core.
import type { TranslationId } from './bible';
import type { CueMode, StageCue, StageCueView } from './cues';
import type { XaltConnectInfo } from './xaltApi';

export type SectionKind =
  | 'verse'
  | 'chorus'
  | 'prechorus'
  | 'bridge'
  | 'tag'
  | 'intro'
  | 'outro'
  | 'other';

/** A chord written above a lyric line, at a character position in that line. */
export interface ChordMark {
  readonly at: number;
  readonly name: string;
}

/** One lyric line with the chords that go over it. */
export interface TextLine {
  readonly text: string;
  readonly chords: readonly ChordMark[];
  /** Where this line came from in the song's text (0-based line number), so an edit can go back to the same place. */
  readonly src?: number;
}

export interface Slide {
  readonly lines: readonly string[];
  /** Chords for each line, in the same order as `lines`. Only present when the song has chords. */
  readonly chords?: readonly (readonly ChordMark[])[];
  /** Picture shown above the text (used by the welcome slide). File name in the media folder. */
  readonly image?: string | null;
  /** The first line is replaced by the time left on this item's countdown. */
  readonly timer?: boolean;
  /** The lines of the song's text this slide came from, when they can be edited. */
  readonly src?: readonly number[];
  /** The picture fills the whole screen instead of sitting above the words. */
  readonly fill?: boolean;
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
  | { readonly kind: 'image'; readonly file: string; readonly maxLuminance: number }
  /** A short looping video. poster is a still frame used for thumbnails, and maxLuminance the brightest area seen in sample frames. */
  | { readonly kind: 'video'; readonly file: string; readonly poster: string | null; readonly maxLuminance: number };

/** Everything the screen needs to draw a background and keep the text readable. */
export interface StageStyle {
  /** CSS background value for a colour or gradient (also the fallback under a picture). */
  readonly base: string;
  /** Picture file name in the media folder (or a video's poster frame), or null. */
  readonly image: string | null;
  /** Looping video file name in the media folder, or null. Only the real projector plays it. */
  readonly video: string | null;
  /** Black overlay strength, 0 to 1. Added automatically so the text always passes WCAG AA. */
  readonly overlay: number;
  readonly textColor: string;
  /** Contrast ratio between the text and the brightest part of the background. */
  readonly contrast: number;
}

/** A picture copied into the app's media folder. */
export interface MediaRef {
  readonly kind: 'image' | 'video' | 'audio';
  readonly file: string;
  readonly poster?: string;
  readonly durationMs?: number;
  /** Original file name without extension, for the media bin. */
  readonly name: string;
  readonly maxLuminance: number;
}

// ---- Props: things shown over the slides, such as a speaker's name or a logo ----

export type PropPosition = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'centre';

export interface Prop {
  readonly id: string;
  /** A lower-third has words; a logo is a picture. */
  readonly kind: 'text' | 'logo';
  readonly name: string;
  readonly title: string;
  readonly subtitle: string;
  /** Picture file in the media folder (for a logo). */
  readonly image: string | null;
  readonly position: PropPosition;
  /** Width as a percentage of the screen, 5 to 60. */
  readonly size: number;
}

/** What the screen draws for a prop. */
export type PropView = Omit<Prop, 'id' | 'name'>;

// ---- Audio (a background track played on the projector PC) ----

export interface AudioState {
  readonly file: string;
  readonly name: string;
  readonly durationMs: number;
  readonly playing: boolean;
  readonly volume: number;
  readonly loop: boolean;
  /** Changes each time a track is started, so the player begins again from the start. */
  readonly nonce: number;
}

export interface AudioDevice {
  readonly id: string;
  readonly label: string;
}

/** What the hidden audio player needs. */
export interface AudioStatus {
  readonly audio: AudioState | null;
  /** Output device id, or null for the computer's default. */
  readonly device: string | null;
}

/** Follow along: listening to the microphone and moving the slides to match the singing. */
export type FollowPhase = 'off' | 'loading' | 'listening' | 'error';

export interface FollowInfo {
  readonly phase: FollowPhase;
  /** What went wrong, when phase is error. */
  readonly message: string | null;
}

/** What the hidden listening window needs. */
export interface FollowStatus {
  readonly on: boolean;
  /** The words in this service's songs, so the speech engine only has to choose between those. */
  readonly words: readonly string[];
}

export interface Welcome {
  readonly text: string;
  readonly image: string | null;
}

// ---- Songs and other service items ----

export type ItemKind = 'song' | 'notice' | 'reading' | 'welcome' | 'closing' | 'countdown' | 'slides' | 'header';

/** One slide of an imported presentation (PowerPoint, or pictures from Canva and others). */
export interface ImportedSlide {
  readonly lines: readonly string[];
  /** A picture in the media folder, or null. */
  readonly image: string | null;
  /** True: the picture fills the whole screen. False: it sits above the words. */
  readonly fill: boolean;
}

/** A picture in the media library (imported by the user). */
export interface MediaEntry {
  readonly kind: 'image' | 'video' | 'audio';
  readonly file: string;
  /** A video's poster frame. */
  readonly poster?: string;
  readonly name: string;
  readonly maxLuminance: number;
  /** Length of an audio track in milliseconds. */
  readonly durationMs?: number;
}

/** A short line that can be shown over the slides, such as "Please silence your phones". */
export interface QuickMessage {
  readonly id: string;
  readonly text: string;
}

// ---- Timers (kept with each service) ----

/** The service clock. It is running when `startedAt` is set. */
export interface ClockState {
  readonly startedAt: number | null;
  readonly elapsedMs: number;
  readonly plannedMin: number;
}

/** One countdown. It is running when `endsAt` is set. */
export interface CountdownState {
  readonly endsAt: number | null;
  readonly remainingMs: number;
}

export interface ServiceTimers {
  readonly clock: ClockState;
  readonly countdowns: Readonly<Record<string, CountdownState>>;
}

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
  /** Most lines on one slide (Reflow). The default is used when this is not set. */
  readonly maxLines?: number;
  readonly ccli?: string;
  readonly copyright?: string;
}

export type SongFormat = 'plain' | 'chordpro';

export interface ParsedSong {
  readonly title: string;
  readonly author: string | null;
  readonly key: string | null;
  readonly format: SongFormat;
  readonly sections: readonly Section[];
  /** CCLI song number and copyright line, from the song's {ccli} and {copyright} lines. */
  readonly ccli?: string;
  readonly copyright?: string;
}

export interface SetlistItemBase {
  readonly id: string;
  /** Operator-only note, for example "Hold on the chorus, then verse 4". */
  readonly cue?: string;
  /** Overrides the song's own background and the default. */
  readonly background?: Background;
  /**
   * A custom order of a song's slides for this service: positions in the song's own slide list.
   * A position may appear twice (repeat the chorus) or not at all (skip a verse).
   */
  readonly order?: readonly number[];
  /**
   * How many slides the song had when `order` was made. If the song's slides change (its words, or Reflow), the order no
   * longer fits and is dropped, instead of picking the wrong slides.
   */
  readonly orderOf?: number;
}

export type SetlistItem = SetlistItemBase &
  (
    | { readonly kind: 'song'; readonly songId: string }
    | { readonly kind: 'countdown'; readonly title: string; readonly minutes: number }
    | { readonly kind: 'notice'; readonly title: string; readonly body: string }
    | { readonly kind: 'reading'; readonly reference: string; readonly text: string }
    | { readonly kind: 'welcome' }
    | { readonly kind: 'closing'; readonly text: string }
    | { readonly kind: 'slides'; readonly title: string; readonly slides: readonly ImportedSlide[] }
    /** A divider in the playlist, such as "Sermon" or "Offertory". It has no slides, so the presenter steps over it. */
    | { readonly kind: 'header'; readonly title: string }
  );

/** The content part of a non-song item, as typed in the editor. */
export type ItemDraft =
  | { readonly kind: 'notice'; readonly title: string; readonly body: string }
  | { readonly kind: 'reading'; readonly reference: string; readonly text: string }
  | { readonly kind: 'welcome' }
  | { readonly kind: 'closing'; readonly text: string }
  | { readonly kind: 'countdown'; readonly title: string; readonly minutes: number }
  | { readonly kind: 'slides'; readonly title: string; readonly slides: readonly ImportedSlide[] }
  | { readonly kind: 'header'; readonly title: string };

/** Finds the slides for a setlist item, or undefined if its song was deleted. */
export type SongLookup = (item: SetlistItem) => Song | undefined;

// ---- What the screens show ----

export interface LyricsView {
  readonly songTitle: string;
  readonly sectionLabel: string;
  readonly sectionKind: SectionKind;
  readonly lines: readonly string[];
  /** Chords for each line, or null when the slide has none. */
  readonly chords: readonly (readonly ChordMark[])[] | null;
  readonly image: string | null;
  readonly style: StageStyle;
  /** Position within the section. */
  readonly slideNumber: number;
  readonly slideCount: number;
  /** Position within the whole song (1-based). */
  readonly songSlideNumber: number;
  readonly songSlideCount: number;
  /** A small credit line (writer, copyright, CCLI number) for the first slide of a song, when switched on. */
  readonly credit?: string | null;
  /** The picture fills the whole screen (an imported picture slide). */
  readonly fill?: boolean;
}

export type SlideView =
  | {
      readonly kind: 'logo';
      readonly lines: readonly string[];
      readonly image: string | null;
      readonly style: StageStyle;
      readonly message: string | null;
      readonly prop: PropView | null;
    }
  | { readonly kind: 'blank' }
  /** Background only, no text. */
  | { readonly kind: 'clear'; readonly style: StageStyle; readonly message: string | null; readonly prop: PropView | null }
  /** A shared screen or window is on the projector. The projector draws the live picture; this only says what it is. */
  | { readonly kind: 'share'; readonly name: string; readonly audio: boolean }
  | ({ readonly kind: 'lyrics'; readonly message: string | null; readonly prop: PropView | null } & LyricsView);

/** live = lyrics, blank = black, logo = welcome slide, clear = background with no text, share = a shared screen or window. */
export type DisplayMode = 'live' | 'blank' | 'logo' | 'clear' | 'share';

/** A screen or window that can be shared onto the projector. */
export interface ShareSource {
  readonly id: string;
  readonly name: string;
  readonly kind: 'screen' | 'window';
  /** A small picture of what it shows now, as a data address, or null. */
  readonly thumbnail: string | null;
  readonly usable: boolean;
  /** Why it cannot be shared, or null. */
  readonly reason: string | null;
}

/** The share that is set up (it may be hidden behind blank, logo or clear). */
export interface ShareState {
  readonly sourceId: string;
  readonly name: string;
  /** Play the computer's sound through the projector PC. */
  readonly audio: boolean;
  readonly volume: number;
  /** Changes each time a share starts, so the projector knows to open a fresh capture. */
  readonly startedAt: number;
}

/** What the projector window needs to run the share. */
export interface ShareStatus {
  /** Output device for the shared sound, or null for the default. */
  readonly outputDevice: string | null;
  readonly share: ShareState | null;
  /** True while the shared picture is the one on screen. */
  readonly showing: boolean;
}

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
  /** Length of a countdown item in minutes, otherwise null. */
  readonly minutes: number | null;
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
  /** The slide's words as written in the song (chords included), for editing. Null when it cannot be edited here. */
  readonly raw?: string | null;
  readonly fill?: boolean;
  readonly image: string | null;
  readonly style: StageStyle;
  readonly current: boolean;
  readonly next: boolean;
}

/** One early item (countdown, welcome, notices) shown as a single thumbnail in the pre-service row. */
export interface PreServiceThumb {
  readonly itemId: string;
  readonly itemIndex: number;
  readonly itemKind: ItemKind;
  readonly title: string;
  readonly slideCount: number;
  readonly active: boolean;
  readonly view: LyricsView;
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
  /** True when the slides of this song have a custom order in this service. */
  readonly customOrder: boolean;
  /** The library song behind this item, for a song item. */
  readonly songId?: string | null;
  /** True when the song has chords (so it can be transposed). */
  readonly hasChords?: boolean;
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
  /** The items before the first song (countdown, welcome, notices), one thumbnail each. */
  readonly preService: readonly PreServiceThumb[];
  readonly outline: readonly OutlineItem[];
}

/** What the optional stage display (for the band and singers) shows. */
export interface StageView {
  readonly clock: ClockState;
  readonly mode: DisplayMode;
  readonly songTitle: string | null;
  readonly sectionLabel: string | null;
  readonly lines: readonly string[];
  /** Chords over the current lines when "show chords" is on and the slide has them, otherwise null. */
  readonly chords: readonly (readonly ChordMark[])[] | null;
  readonly nextLabel: string | null;
  readonly nextLines: readonly string[];
  readonly nextChords: readonly (readonly ChordMark[])[] | null;
  /** A cue for the band and singers (a note, with or without a countdown), or null. Never shown to the congregation. */
  readonly cue?: StageCueView | null;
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
  /** True while the window fills its screen. False when it was taken out of full-screen on purpose. */
  readonly fullscreen: boolean;
}

export interface RemoteInfo {
  readonly running: boolean;
  readonly url: string | null;
  /** Links for the web display: the projector picture and the stage screen, for any browser on the Wi-Fi. */
  readonly displayUrl: string | null;
  readonly stageUrl: string | null;
}

export interface AppSettings {
  readonly welcome: Welcome;
  readonly defaultBackground: Background;
  readonly messages: readonly QuickMessage[];
  readonly media: readonly MediaEntry[];
  /** Show chords above the lyrics on the stage display. */
  readonly showChords: boolean;
  readonly props: readonly Prop[];
  /** Where audio and shared sound come out. Null is the computer's default. */
  readonly audioDevice: AudioDevice | null;
  /** The Xalt link with its secret part hidden, or null when no link is saved. The real link never leaves the main process. */
  readonly xaltLink: string | null;
  /** Saved cues for the stage display. */
  readonly stageCues: readonly StageCue[];
  /** The Bible translation the Scripture window starts with. */
  readonly bibleTranslation: TranslationId;
  /** Show a small credit line on the first slide of each song. */
  readonly showCredit: boolean;
  /** The church uses CCLI (or another song licence): shows the licence report, the CCLI and copyright boxes and the credit line. */
  readonly licenceTools: boolean;
}

/** The cue on the stage display now, with the time left if it has a countdown. */
export interface StageCueState {
  /** The saved cue it came from, or null for one shown without saving. */
  readonly id: string | null;
  readonly text: string;
  readonly mode: CueMode;
  readonly remainingMs: number | null;
}

export interface AppSnapshot {
  readonly stageCue: StageCueState | null;
  /** Whether this computer is signed in to Xalt, and the code to show while it is signing in. */
  readonly xaltConnect: XaltConnectInfo;
  readonly follow: FollowInfo;
  readonly audio: AudioState | null;
  readonly activePropId: string | null;
  readonly share: ShareState | null;
  readonly timers: ServiceTimers;
  readonly activeMessageId: string | null;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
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

