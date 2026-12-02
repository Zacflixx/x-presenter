import type { PassageResult } from './bible';
import type { ReportRow } from './licence';
import type { PresenterCommand } from './presenter';
import type { FeedResult, XaltService } from './xalt';
import type {
  AppSnapshot,
  AudioDevice,
  AudioStatus,
  FollowPhase,
  FollowStatus,
  Background,
  ItemDraft,
  MediaRef,
  Prop,
  QuickMessage,
  SetlistItem,
  ShareSource,
  ShareStatus,
  SlideView,
  StageView,
  Welcome
} from './types';

/** Names of the messages between the windows and the main process. */
export const CHANNELS = {
  getSnapshot: 'xp:get-snapshot',
  snapshot: 'xp:snapshot',
  dispatch: 'xp:dispatch',
  getSong: 'xp:get-song',
  getItem: 'xp:get-item',
  importFiles: 'xp:import-files',
  pickImage: 'xp:pick-image',
  pickVideo: 'xp:pick-video',
  openOutput: 'xp:open-output',
  closeOutput: 'xp:close-output',
  setOutputFullscreen: 'xp:set-output-fullscreen',
  getProjectorView: 'xp:get-projector-view',
  projectorView: 'xp:projector-view',
  getStageView: 'xp:get-stage-view',
  stageView: 'xp:stage-view',
  menu: 'xp:menu',
  bibleLookup: 'xp:bible-lookup',
  getLicenceReport: 'xp:get-licence-report',
  saveTextFile: 'xp:save-text-file',
  shareSources: 'xp:share-sources',
  pickAudio: 'xp:pick-audio',
  audioDevices: 'xp:audio-devices',
  fetchXalt: 'xp:fetch-xalt',
  audioStatus: 'xp:audio-status',
  followStatus: 'xp:follow-status',
  getFollowStatus: 'xp:get-follow-status',
  followHeard: 'xp:follow-heard',
  followState: 'xp:follow-state',
  getAudioStatus: 'xp:get-audio-status',
  audioProgress: 'xp:audio-progress',
  audioProgressOut: 'xp:audio-progress-out',
  shareStatus: 'xp:share-status',
  getShareStatus: 'xp:get-share-status'
} as const;

/** Commands the native menu sends to the operator window (things only the window can do, such as opening a dialog). */
export type MenuCommand =
  | 'open-licence'
  | 'new-song'
  | 'import-songs'
  | 'open-library'
  | 'open-services'
  | 'open-appearance'
  | 'open-messages'
  | 'reflow'
  | 'edit-current'
  | 'shortcuts'
  | 'focus-search'
  | 'add-notice'
  | 'add-reading'
  | 'add-welcome'
  | 'add-closing'
  | 'add-countdown'
  | 'add-scripture'
  | 'import-xalt';

/** The two extra windows. */
export type OutputName = 'projector' | 'stage';

/** Everything the operator window can ask the app to do. */
export type AppAction =
  | PresenterCommand
  | {
      readonly type: 'song/save';
      readonly id: string | null;
      readonly title: string;
      readonly source: string;
      /** The song's own background, or null to use the default. */
      readonly background: Background | null;
    }
  | { readonly type: 'song/delete'; readonly id: string }
  /** Reflow: how many lines go on one slide. Null goes back to the default. */
  | { readonly type: 'song/reflow'; readonly id: string; readonly maxLines: number | null }
  | { readonly type: 'settings/chords'; readonly show: boolean }
  /** Show a small credit line (writer, copyright, CCLI number) on the first slide of each song. */
  | { readonly type: 'settings/credit'; readonly show: boolean }
  | { readonly type: 'setlist/add'; readonly songId: string }
  | { readonly type: 'setlist/remove'; readonly itemId: string }
  | { readonly type: 'setlist/move'; readonly itemId: string; readonly delta: -1 | 1 }
  | { readonly type: 'setlist/clear' }
  | { readonly type: 'setlist/cue'; readonly itemId: string; readonly cue: string }
  | { readonly type: 'item/add'; readonly draft: ItemDraft; readonly background: Background | null }
  | {
      readonly type: 'item/update';
      readonly itemId: string;
      /** New text for a notice, reading or closing item. Null keeps the text. */
      readonly draft: ItemDraft | null;
      /** The item's own background, or null to use the song's or the default. */
      readonly background: Background | null;
    }
  /** Save (or, with null, forget) the private link from Xalt. */
  | { readonly type: 'xalt/link'; readonly link: string | null }
  /** Build a service from a setlist fetched from Xalt. */
  | { readonly type: 'xalt/import'; readonly service: XaltService }
  /** Switch Follow along on or off. */
  | { readonly type: 'follow/set'; readonly on: boolean }
  | { readonly type: 'service/title'; readonly title: string }
  | { readonly type: 'service/new'; readonly title: string; readonly date: string }
  | { readonly type: 'service/open'; readonly id: string }
  | { readonly type: 'service/rename'; readonly id: string; readonly title: string }
  | { readonly type: 'service/date'; readonly id: string; readonly date: string }
  | { readonly type: 'service/duplicate'; readonly id: string }
  | { readonly type: 'service/delete'; readonly id: string }
  | { readonly type: 'settings/welcome'; readonly welcome: Welcome }
  | { readonly type: 'settings/background'; readonly background: Background }
  | { readonly type: 'settings/messages'; readonly messages: readonly QuickMessage[] }
  | { readonly type: 'media/remove'; readonly file: string }
  /** Drag and drop in the setlist. */
  | { readonly type: 'setlist/reorder'; readonly itemId: string; readonly toIndex: number }
  /** Drag and drop of slides within a song, for this service only. Positions are in the arranged order. */
  | { readonly type: 'item/slideMove'; readonly itemId: string; readonly from: number; readonly to: number }
  | { readonly type: 'item/slideReset'; readonly itemId: string }
  /** Repeat a slide straight after itself, or leave it out, for this service only. `index` is the arranged position. */
  | { readonly type: 'item/slideDuplicate'; readonly itemId: string; readonly index: number }
  | { readonly type: 'item/slideRemove'; readonly itemId: string; readonly index: number }
  /** Put a copy of a setlist item straight after it. */
  | { readonly type: 'setlist/duplicate'; readonly itemId: string }
  | { readonly type: 'timer/clock'; readonly op: 'start' | 'pause' | 'reset' | 'planned'; readonly minutes?: number }
  | { readonly type: 'timer/countdown'; readonly itemId: string; readonly op: 'start' | 'pause' | 'reset' }
  | { readonly type: 'message/show'; readonly id: string | null }
  /** Share a screen or window onto the projector (and show it). */
  | { readonly type: 'share/start'; readonly sourceId: string; readonly name: string; readonly audio: boolean }
  | { readonly type: 'share/toggle' }
  | { readonly type: 'share/stop' }
  | { readonly type: 'share/audio'; readonly audio: boolean }
  | { readonly type: 'share/volume'; readonly volume: number }
  /** The projector reports that the capture ended (the window was closed, or it could not start). */
  | { readonly type: 'share/ended'; readonly reason: string }
  /** Background music on the projector PC. */
  | { readonly type: 'audio/play'; readonly file: string }
  | { readonly type: 'audio/toggle' }
  | { readonly type: 'audio/stop' }
  | { readonly type: 'audio/volume'; readonly volume: number }
  | { readonly type: 'audio/loop'; readonly loop: boolean }
  | { readonly type: 'audio/device'; readonly device: AudioDevice | null }
  /** The player reports that the track finished or could not play (reason is null for a normal finish). */
  | { readonly type: 'audio/ended'; readonly reason: string | null }
  | { readonly type: 'prop/save'; readonly prop: Prop }
  | { readonly type: 'prop/delete'; readonly id: string }
  | { readonly type: 'prop/show'; readonly id: string | null }
  | { readonly type: 'history/undo' }
  | { readonly type: 'history/redo' };

export interface EditableSong {
  readonly id: string;
  readonly title: string;
  readonly source: string;
  readonly background: Background | null;
  /** Lines per slide chosen with Reflow, or null for the default. */
  readonly maxLines: number | null;
}

/** The API the preload script exposes to the windows as window.xp. */
export interface XPApi {
  getSnapshot(): Promise<AppSnapshot>;
  onSnapshot(callback: (snapshot: AppSnapshot) => void): () => void;
  dispatch(action: AppAction): void;
  getSong(id: string): Promise<EditableSong | null>;
  getItem(itemId: string): Promise<SetlistItem | null>;
  /** Opens a file picker and imports the chosen files. Resolves with how many songs were added. */
  importFiles(): Promise<number>;
  /** Opens a picture picker and copies the picture into the app. Null if cancelled or unreadable. */
  pickImage(): Promise<MediaRef | null>;
  /** Opens a video picker, copies the video into the app and checks it plays. Null if cancelled or unusable. */
  pickVideo(): Promise<MediaRef | null>;
  openOutput(name: OutputName, displayId: number): void;
  closeOutput(name: OutputName): void;
  /** Take an output window out of full-screen (to reach the desktop) or put it back. */
  setOutputFullscreen(name: OutputName, on: boolean): void;
  getProjectorView(): Promise<SlideView>;
  onProjectorView(callback: (view: SlideView) => void): () => void;
  getStageView(): Promise<StageView>;
  onStageView(callback: (view: StageView) => void): () => void;
  onMenu(callback: (command: MenuCommand) => void): () => void;
  /** Looks up a Bible passage such as "Psalm 46:1-3" in the bundled World English Bible. */
  lookupBible(reference: string): Promise<PassageResult>;
  /** The songs shown between two days (YYYY-MM-DD, inclusive), for the licence report. */
  getLicenceReport(from: string, to: string): Promise<readonly ReportRow[]>;
  /** Asks where to save, then writes a text file. Resolves true when it was saved. */
  saveTextFile(suggestedName: string, text: string): Promise<boolean>;
  /** Fetches the setlists from Xalt using the saved link. */
  fetchXalt(): Promise<FeedResult>;
  /** Lists the screens and windows that can be shared. */
  listShareSources(): Promise<ShareSource[]>;
  getShareStatus(): Promise<ShareStatus>;
  onShareStatus(callback: (status: ShareStatus) => void): () => void;
  /** Opens an audio picker, copies the track into the app and checks it plays. Null if cancelled or unusable. */
  pickAudio(): Promise<MediaRef | null>;
  /** The speakers and headphones this computer can play through. */
  listAudioDevices(): Promise<AudioDevice[]>;
  getFollowStatus(): Promise<FollowStatus>;
  onFollowStatus(callback: (status: FollowStatus) => void): () => void;
  /** Used by the hidden listening window: what the speech engine heard. */
  reportFollowHeard(text: string, final: boolean): void;
  /** Used by the hidden listening window: whether it is loading, listening or has failed. */
  reportFollowState(phase: FollowPhase, message: string | null): void;
  getAudioStatus(): Promise<AudioStatus>;
  onAudioStatus(callback: (status: AudioStatus) => void): () => void;
  /** Used by the hidden audio player to say how far through the track it is. */
  reportAudioProgress(positionMs: number, durationMs: number): void;
  onAudioProgress(callback: (progress: AudioProgress) => void): () => void;
}

export interface AudioProgress {
  readonly positionMs: number;
  readonly durationMs: number;
}
