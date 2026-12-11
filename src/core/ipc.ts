import type { PassageResult } from './bible';
import type { CueMode } from './cues';
import type { ReportRow } from './licence';
import type { TranslationId } from './bible';
import type { PresenterCommand } from './presenter';
import type { FeedResult, XaltService, XaltSong } from './xalt';
import type { Reply, XaltLibrarySong, XaltServiceSummary } from './xaltApi';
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
  importSlides: 'xp:import-slides',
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
  xaltConnectStart: 'xp:xalt-connect-start',
  xaltConnectCancel: 'xp:xalt-connect-cancel',
  xaltSignOut: 'xp:xalt-sign-out',
  xaltServices: 'xp:xalt-services',
  xaltImportService: 'xp:xalt-import-service',
  xaltSongs: 'xp:xalt-songs',
  xaltAddSongs: 'xp:xalt-add-songs',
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
  getShareStatus: 'xp:get-share-status',
  tidyMedia: 'xp:tidy-media'
} as const;

/** Commands the native menu sends to the operator window (things only the window can do, such as opening a dialog). */
export type MenuCommand =
  | 'import-slides'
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
  /** Save a cue for the stage display (an empty id makes a new one), or delete one. */
  | { readonly type: 'stagecue/save'; readonly cue: { readonly id: string; readonly text: string; readonly mode: CueMode; readonly minutes: number | null } }
  | { readonly type: 'stagecue/delete'; readonly id: string }
  /** Show a saved cue on the stage display, or hide the one showing (null). */
  | { readonly type: 'stagecue/show'; readonly id: string | null }
  /** Show a cue straight away without saving it. */
  | { readonly type: 'stagecue/now'; readonly text: string; readonly mode: CueMode; readonly minutes: number | null }
  /** The Bible translation the Scripture window starts with. */
  | { readonly type: 'settings/bible'; readonly translation: TranslationId }
  /** Switch the CCLI and licence tools on or off for this church. */
  | { readonly type: 'settings/licence'; readonly on: boolean }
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
  /** Add songs from the Xalt library to this computer's library, and to the open service when `toService` is true. */
  | { readonly type: 'xalt/songs'; readonly songs: readonly XaltSong[]; readonly toService: boolean }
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
  /** Move every chord in a song up or down by some semitones (and its key). Changes the song in the library. */
  | { readonly type: 'song/transpose'; readonly id: string; readonly steps: number }
  /** Change the words of one slide. The change is made in the song itself (the library), so it applies to every service. */
  | { readonly type: 'song/editSlide'; readonly itemId: string; readonly sectionIndex: number; readonly slideIndex: number; readonly text: string }
  /** Repeat a slide straight after itself, or leave it out, for this service only. `index` is the arranged position. */
  | { readonly type: 'item/slideDuplicate'; readonly itemId: string; readonly index: number }
  | { readonly type: 'item/slideRemove'; readonly itemId: string; readonly index: number }
  /** Put a copy of a setlist item straight after it. */
  | { readonly type: 'setlist/duplicate'; readonly itemId: string }
  | { readonly type: 'timer/clock'; readonly op: 'start' | 'pause' | 'reset' | 'planned'; readonly minutes?: number }
  | { readonly type: 'timer/countdown'; readonly itemId: string; readonly op: 'start' | 'pause' | 'reset' }
  | { readonly type: 'message/show'; readonly id: string | null }
  /** Clear All: hide the text, the prop and the quick message, and fade out the music. The background stays. */
  | { readonly type: 'clearAll' }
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

/** What the media tidy-up found (or moved to the Recycle Bin). */
export interface MediaTidy {
  readonly count: number;
  readonly bytes: number;
  /** Files that could not be moved (for example open in another program). */
  readonly failed: number;
}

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
  /** Asks for a PowerPoint (.pptx) file or some pictures and adds them to the service as slides. The result is shown as a message. */
  importSlides(): Promise<void>;
  /** Opens a picture picker and copies the picture into the app. Null if cancelled or unreadable. */
  pickImage(): Promise<MediaRef | null>;
  /** Opens a video picker, copies the video into the app and checks it plays. Null if cancelled or unusable. */
  pickVideo(): Promise<MediaRef | null>;
  /** Finds media files nothing uses. With `remove` true they are moved to the Recycle Bin. */
  tidyMedia(remove: boolean): Promise<MediaTidy>;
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
  /** Looks up a passage in one of the bundled Bibles (the World English Bible if none is named). */
  lookupBible(reference: string, translation?: TranslationId): Promise<PassageResult>;
  /** Sign in with Xalt: shows a code and opens Xalt in the browser. Progress arrives in the snapshot. */
  xaltConnectStart(): Promise<void>;
  xaltConnectCancel(): Promise<void>;
  /** Forget the key on this computer. */
  xaltSignOut(): Promise<void>;
  xaltServices(): Promise<Reply<readonly XaltServiceSummary[]>>;
  /** Builds (or rebuilds) a service from Xalt. The reply says what happened. */
  xaltImportService(id: string): Promise<Reply<string>>;
  xaltSongs(): Promise<Reply<readonly XaltLibrarySong[]>>;
  /** Adds songs to the library, each optionally moved into a key, and to the open service when asked. */
  xaltAddSongs(items: readonly { readonly id: string; readonly key: string | null }[], toService: boolean): Promise<Reply<string>>;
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
