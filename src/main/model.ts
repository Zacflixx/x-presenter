import { deckOf, duplicateInOrder, moveInOrder, removeFromOrder, slideCount } from '../core/decks';
import { replaceSlideText } from '../core/edit';
import { hasChords, transposeSource } from '../core/transpose';
import { isMediaName, isPictureName, isVideoName } from '../core/media';
import { cleanProp, MAX_PROPS, SAMPLE_PROPS } from '../core/props';
import type { AppAction, EditableSong } from '../core/ipc';
import { parseSong, UNTITLED } from '../core/parser';
import { hear as hearSpeech, START_FOLLOW } from '../core/follow';
import { isTranslationId } from '../core/bible';
import type { RemoteView } from '../core/remote';
import { cleanCue, cueNeedsRedraw, cueView, MAX_CUES, startCue } from '../core/cues';
import type { ActiveCue } from '../core/cues';
import { DEFAULT_CUES } from '../core/cues';
import { addUsage, buildReport, isDay } from '../core/licence';
import type { ReportRow } from '../core/licence';
import type { FollowState } from '../core/follow';
import { checkLink, cleanXaltSong, maskLink, parseFeed, planService, songKey, songSource, XALT_FEED_VERSION } from '../core/xalt';
import type { XaltService } from '../core/xalt';
import { applyPresenterCommand, followWindow, initialPresenter, lyricVocabulary, reconcile } from '../core/presenter';
import type { PresenterState } from '../core/presenter';
import {
  cleanTitle,
  duplicateService,
  isIsoDate,
  newService,
  START_CURSOR,
  summarise,
  todayIso
} from '../core/services';
import type { ServiceRecord } from '../core/services';
import { addDraft, addSong, duplicateItem, moveItem, moveTo, removeItem, removeSong, setCue, setOrder, updateItem } from '../core/setlist';
import { clampLines } from '../core/slides';
import { clampVolume, DEFAULT_SHARE_VOLUME, isShareId } from '../core/share';
import { DEFAULT_BACKGROUND } from '../core/style';
import {
  anyRunning,
  clockUntouched,
  countdownRemainingMs,
  pauseClock,
  pauseCountdown,
  resetClock,
  resetCountdown,
  setPlanned,
  settle,
  startClock,
  startCountdown
} from '../core/timers';
import type {
  AppSettings,
  AudioState,
  AudioStatus,
  FollowInfo,
  StageCueState,
  FollowPhase,
  FollowStatus,
  Background,
  MediaRef,
  OperatorView,
  ServiceSummary,
  ServiceTimers,
  SetlistItem,
  ShareState,
  ShareStatus,
  SlideView,
  Song,
  SongSummary,
  StageView
} from '../core/types';
import { buildOperatorView, buildProjectorView, buildStageView, propViewOf } from '../core/view';
import type { ViewExtras } from '../core/view';
import { DEFAULT_MESSAGES, DEFAULT_REMOTE_PORT } from './persistence';
import type { Persistence, StoredData, StoredScreen, StoredSettings, StoredSong } from './persistence';

// Public domain (John Newton, 1779). Shown on first run so the app is not empty.
const SAMPLE_SOURCE = `Verse 1
Amazing grace, how sweet the sound,
That saved a wretch like me;
I once was lost, but now am found,
Was blind, but now I see.

Verse 2
'Twas grace that taught my heart to fear,
And grace my fears relieved;
How precious did that grace appear
The hour I first believed.

Verse 3
Through many dangers, toils and snares,
I have already come;
'Tis grace hath brought me safe thus far,
And grace will lead me home.
`;

export interface ModelDeps {
  readonly newId: () => string;
  readonly newToken: () => string;
  readonly now: () => Date;
}

export interface ModelSnapshot {
  readonly follow: FollowInfo;
  readonly audio: AudioState | null;
  readonly stageCue: StageCueState | null;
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
}

interface SongRecord {
  readonly title: string;
  readonly source: string;
  readonly background?: Background;
  readonly maxLines?: number;
}

/** What undo and redo restore: the songs, and the items of the service that was open. */
interface HistoryEntry {
  readonly records: ReadonlyMap<string, SongRecord>;
  readonly serviceId: string;
  readonly items: readonly SetlistItem[];
}

const HISTORY_LIMIT = 100;
const DEFAULT_AUDIO_VOLUME = 0.7;

/** Actions that undo and redo cover: edits to songs and to the setlist. */
function isUndoable(action: AppAction): boolean {
  switch (action.type) {
    case 'song/save':
    case 'song/reflow':
    case 'song/delete':
    case 'setlist/add':
    case 'setlist/remove':
    case 'setlist/move':
    case 'setlist/clear':
    case 'setlist/cue':
    case 'setlist/reorder':
    case 'item/add':
    case 'item/update':
    case 'item/slideMove':
    case 'item/slideReset':
    case 'xalt/songs':
    case 'song/editSlide':
    case 'song/transpose':
    case 'item/slideDuplicate':
    case 'item/slideRemove':
    case 'setlist/duplicate':
      return true;
    default:
      return false;
  }
}

/**
 * The single source of truth for songs, services and what is on screen.
 * It has no Electron imports, so it can be tested with an in-memory Persistence.
 */
export class AppModel {
  private readonly songs = new Map<string, Song>();
  private records = new Map<string, SongRecord>();
  private services: ServiceRecord[] = [];
  private currentId = '';
  private presenter: PresenterState = initialPresenter();
  private settings: StoredSettings;
  private activeMessageId: string | null = null;
  /** A shared screen or window. Not saved: a share never survives a restart. */
  private share: ShareState | null = null;
  /** The background track. Not saved: music never starts by itself after a restart. */
  private audio: AudioState | null = null;
  /** Follow along. Not saved: the microphone never starts by itself after a restart. */
  private followInfo: FollowInfo = { phase: 'off', message: null };
  private followState: FollowState = START_FOLLOW;
  /** The cue on the stage display, if any. Not saved: a cue never comes back by itself after a restart. */
  private activeCue: ActiveCue | null = null;
  /** The prop on screen, if any. Not saved. */
  private activePropId: string | null = null;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private decks = new WeakMap<SetlistItem, Song | null>();
  private undoStack: HistoryEntry[] = [];
  private redoStack: HistoryEntry[] = [];

  /** The slides for a setlist item (a song from the library, or a notice, reading and so on). */
  readonly lookup = (item: SetlistItem): Song | undefined => {
    let deck = this.decks.get(item);
    if (deck === undefined) {
      deck = deckOf(item, (id) => this.songs.get(id), this.settings.welcome) ?? null;
      this.decks.set(item, deck);
    }
    return deck ?? undefined;
  };

  constructor(
    private readonly persistence: Persistence,
    private readonly deps: ModelDeps,
    private readonly onChange: () => void
  ) {
    const stored = persistence.load();
    if (stored) {
      for (const s of stored.songs) this.putSong(s.id, s.title, s.source, s.background, s.maxLines);
      this.services = [...stored.services];
      this.currentId = stored.currentServiceId;
      this.settings = stored.settings;
    } else {
      this.settings = {
        projector: null,
        stage: null,
        remoteToken: deps.newToken(),
        remotePort: DEFAULT_REMOTE_PORT,
        welcome: { text: 'Welcome', image: null },
        defaultBackground: DEFAULT_BACKGROUND,
        messages: DEFAULT_MESSAGES,
        media: [],
        showChords: false,
        props: SAMPLE_PROPS,
        audioDevice: null,
        xaltLink: null,
        stageCues: DEFAULT_CUES,
        bibleTranslation: 'web',
        showCredit: false,
        licenceTools: true,
        usage: []
      };
      const sample = this.putSong(deps.newId(), 'Amazing Grace', SAMPLE_SOURCE);
      const service = newService(deps.newId(), 'Sunday Service', this.today());
      this.services = [{ ...service, items: addSong([], sample.id, deps.newId()) }];
      this.currentId = service.id;
    }
    if (this.services.length === 0) {
      const service = newService(deps.newId(), 'Sunday Service', this.today());
      this.services = [service];
      this.currentId = service.id;
    }
    if (!this.services.some((s) => s.id === this.currentId)) this.currentId = this.services[0]?.id ?? '';
    // Resume where the service was, but always start on the logo so nothing shows by surprise.
    this.presenter = reconcile({ cursor: this.current().cursor, mode: 'logo' }, this.current().items, this.lookup);
    this.saveNow();
  }

  // ---- reading ----

  private today(): string {
    return todayIso(this.deps.now());
  }

  private nowMs(): number {
    return this.deps.now().getTime();
  }

  private current(): ServiceRecord {
    const found = this.services.find((s) => s.id === this.currentId) ?? this.services[0];
    if (!found) throw new Error('No service');
    return found;
  }

  private items(): readonly SetlistItem[] {
    return this.current().items;
  }

  /** Seconds left on every countdown in the current service. */
  private countdownSeconds(): Record<string, number> {
    const now = this.nowMs();
    const timers = this.current().timers;
    const out: Record<string, number> = {};
    for (const item of this.items()) {
      if (item.kind !== 'countdown') continue;
      out[item.id] = Math.ceil(countdownRemainingMs(timers.countdowns[item.id], item.minutes * 60000, now) / 1000);
    }
    return out;
  }

  private extras(): ViewExtras {
    const message = this.settings.messages.find((m) => m.id === this.activeMessageId);
    const activeProp = this.settings.props.find((p) => p.id === this.activePropId);
    return {
      welcome: this.settings.welcome,
      defaultBackground: this.settings.defaultBackground,
      timers: this.countdownSeconds(),
      message: message?.text ?? null,
      share: this.share ? { name: this.share.name, audio: this.share.audio } : null,
      prop: activeProp ? propViewOf(activeProp) : null,
      showCredit: this.settings.showCredit && this.settings.licenceTools
    };
  }

  appSettings(): AppSettings {
    return {
      welcome: this.settings.welcome,
      defaultBackground: this.settings.defaultBackground,
      messages: this.settings.messages,
      media: this.settings.media,
      showChords: this.settings.showChords,
      props: this.settings.props,
      audioDevice: this.settings.audioDevice,
      xaltLink: this.settings.xaltLink === null ? null : maskLink(this.settings.xaltLink),
      showCredit: this.settings.showCredit,
      licenceTools: this.settings.licenceTools,
      stageCues: this.settings.stageCues,
      bibleTranslation: this.settings.bibleTranslation
    };
  }

  /** The saved Xalt link, for the main process only. */
  xaltLink(): string | null {
    return this.settings.xaltLink;
  }

  snapshot(): ModelSnapshot {
    const songs: SongSummary[] = [...this.songs.values()]
      .map((s) => ({ id: s.id, title: s.title, author: s.author, sectionCount: s.sections.length }))
      .sort((a, b) => a.title.localeCompare(b.title, 'en-GB', { sensitivity: 'base' }));
    return {
      follow: this.followInfo,
      audio: this.audio,
      stageCue: this.activeCue ? { id: this.activeCue.id, ...(cueView(this.activeCue, this.nowMs()) ?? { text: '', mode: 'bottom' as const, remainingMs: null }) } : null,
      activePropId: this.activePropId,
      share: this.share,
      timers: this.current().timers,
      activeMessageId: this.activeMessageId,
      canUndo: this.undoStack.length > 0,
      canRedo: this.redoStack.length > 0,
      serviceTitle: this.current().title,
      currentServiceId: this.currentId,
      services: summarise(this.services),
      songs,
      operator: this.operatorView(),
      settings: this.appSettings()
    };
  }

  operatorView(): OperatorView {
    return buildOperatorView(this.presenter, this.items(), this.lookup, this.extras());
  }

  /** What the phone remote shows: the slides, plus the shared screen, the props and the music. */
  remoteView(): RemoteView {
    return {
      ...this.operatorView(),
      remote: {
        share: this.share ? { name: this.share.name, showing: this.presenter.mode === 'share' } : null,
        props: this.settings.props.map((p) => ({ id: p.id, name: p.name })),
        activePropId: this.activePropId,
        audio: this.audio ? { name: this.audio.name, playing: this.audio.playing } : null
      }
    };
  }

  projectorView(): SlideView {
    return buildProjectorView(this.presenter, this.items(), this.lookup, this.extras());
  }

  /** What the projector window needs to run the share. */
  shareStatus(): ShareStatus {
    return {
      share: this.share,
      showing: this.share !== null && this.presenter.mode === 'share',
      outputDevice: this.settings.audioDevice?.id ?? null
    };
  }

  /** What the hidden audio player needs. */
  followStatus(): FollowStatus {
    return { on: this.followInfo.phase !== 'off', words: this.followInfo.phase === 'off' ? [] : lyricVocabulary(this.items(), this.lookup) };
  }

  /** The listening window says how it is getting on. */
  setFollowPhase(phase: FollowPhase, message: string | null): void {
    if (this.followInfo.phase === 'off') return;
    this.followInfo = { phase: phase === 'off' ? 'error' : phase, message: message === null ? null : message.slice(0, 200) };
    this.onChange();
  }

  /**
   * Words heard by the microphone. Only moves the slides while one is live: it never shows a slide
   * that is hidden by Blank, Logo, Clear or Share. Returns true if the slide moved.
   */
  hear(text: string, final: boolean): boolean {
    if (this.followInfo.phase === 'off' || typeof text !== 'string' || text.length > 2000) return false;
    const context = followWindow(this.presenter, this.items(), this.lookup);
    if (!context) return false;
    const result = hearSpeech(this.followState, text, final, context.texts, context.index, this.nowMs());
    this.followState = result.state;
    if (result.move === 0 || this.presenter.mode !== 'live') return false;
    const command = result.move < 0 ? 'prev' : 'next';
    for (let i = 0; i < Math.abs(result.move); i++) {
      this.presenter = applyPresenterCommand(this.presenter, { type: command }, this.items(), this.lookup);
    }
    this.recordUsage();
    this.stashCursor();
    this.onChange();
    return true;
  }

  /** The songs shown between two days (inclusive), for the licence report. */
  licenceReport(from: unknown, to: unknown): ReportRow[] {
    if (typeof from !== 'string' || typeof to !== 'string' || !isDay(from) || !isDay(to)) return [];
    return buildReport(this.settings.usage, from, to);
  }

  audioStatus(): AudioStatus {
    return { audio: this.audio, device: this.settings.audioDevice?.id ?? null };
  }

  stageView(): StageView {
    return buildStageView(this.operatorView(), this.current().timers.clock, this.settings.showChords, cueView(this.activeCue, this.nowMs()));
  }

  getEditable(id: string): EditableSong | null {
    const s = this.records.get(id);
    return s ? { id, title: s.title, source: s.source, background: s.background ?? null, maxLines: s.maxLines ?? null } : null;
  }

  getItem(itemId: string): SetlistItem | null {
    return this.items().find((i) => i.id === itemId) ?? null;
  }

  getSettings(): StoredSettings {
    return this.settings;
  }

  /**
   * Called every second by the app. Stops countdowns that have run out.
   * Returns true when the screens need a fresh picture (a countdown is running or just finished).
   */
  tick(): boolean {
    const now = this.nowMs();
    const timers = this.current().timers;
    const settled = settle(timers, now);
    if (settled !== timers) {
      this.patchService(this.currentId, { timers: settled }, false);
      this.saveNow();
      return true;
    }
    return (
      cueNeedsRedraw(this.activeCue, now) ||
      this.items().some((i) => i.kind === 'countdown' && (timers.countdowns[i.id]?.endsAt ?? null) !== null)
    );
  }

  // ---- changing ----

  setScreenSetting(name: 'projector' | 'stage', screen: StoredScreen | null): void {
    this.settings = { ...this.settings, [name]: screen };
    this.saveNow();
  }

  /** Adds a picture to the media library (called after a picture is imported). */
  addMedia(ref: MediaRef): void {
    if (this.settings.media.some((m) => m.file === ref.file)) return;
    const media = [...this.settings.media, { kind: ref.kind, file: ref.file, ...(ref.poster ? { poster: ref.poster } : {}), ...(ref.durationMs !== undefined ? { durationMs: ref.durationMs } : {}), name: ref.name.slice(0, 60) || (ref.kind === 'video' ? 'Loop' : ref.kind === 'audio' ? 'Track' : 'Picture'), maxLuminance: ref.maxLuminance }];
    this.settings = { ...this.settings, media };
    this.saveNow();
    this.onChange();
  }

  /** Applies an action. Returns a short message if it could not be done, otherwise null. */
  dispatch(action: AppAction): string | null {
    if (action.type === 'history/undo') return this.undo();
    if (action.type === 'history/redo') return this.redo();

    const before = isUndoable(action) ? this.captureHistory() : null;
    let problem: string | null = null;
    switch (action.type) {
      case 'next':
      case 'prev':
      case 'blank':
      case 'logo':
      case 'clear':
      case 'live':
      case 'jump':
        this.presenter = applyPresenterCommand(this.presenter, action, this.items(), this.lookup);
        this.maybeStartClock();
        this.recordUsage();
        this.saveSoon();
        break;
      case 'song/save':
        problem = this.saveSong(action.id, action.title, action.source, action.background);
        break;
      case 'song/delete':
        this.songs.delete(action.id);
        this.records = new Map([...this.records].filter(([id]) => id !== action.id));
        this.services = this.services.map((s) => ({ ...s, items: removeSong(s.items, action.id) }));
        this.afterItemsChange();
        break;
      case 'setlist/add':
        if (this.songs.has(action.songId)) {
          this.setItems(addSong(this.items(), action.songId, this.deps.newId()));
        }
        break;
      case 'setlist/remove':
        this.setItems(removeItem(this.items(), action.itemId));
        break;
      case 'setlist/move':
        this.setItems(moveItem(this.items(), action.itemId, action.delta));
        break;
      case 'setlist/reorder':
        this.setItems(moveTo(this.items(), action.itemId, action.toIndex));
        break;
      case 'setlist/clear':
        this.setItems([]);
        break;
      case 'setlist/cue':
        this.replaceCurrent({ items: setCue(this.items(), action.itemId, action.cue) });
        this.saveNow();
        break;
      case 'item/add': {
        const id = this.deps.newId();
        let items = addDraft(this.items(), action.draft, id);
        if (action.background) items = updateItem(items, id, null, this.cleanBackground(action.background));
        this.setItems(items);
        break;
      }
      case 'item/update':
        this.setItems(updateItem(this.items(), action.itemId, action.draft, this.cleanBackground(action.background)));
        break;
      case 'item/slideMove': {
        problem = this.moveSlide(action.itemId, action.from, action.to);
        break;
      }
      case 'item/slideReset':
        this.setItems(setOrder(this.items(), action.itemId, null));
        break;
      case 'item/slideDuplicate':
        problem = this.changeOrder(action.itemId, (order, total) => duplicateInOrder(order, total, action.index));
        break;
      case 'item/slideRemove':
        problem = this.changeOrder(action.itemId, (order, total) => removeFromOrder(order, total, action.index));
        break;
      case 'setlist/duplicate':
        this.setItems(duplicateItem(this.items(), action.itemId, this.deps.newId()));
        break;
      case 'service/title':
        this.replaceCurrent({ title: cleanTitle(action.title) });
        this.saveNow();
        break;
      case 'service/new':
        this.openService(this.addService(action.title, action.date).id);
        break;
      case 'service/open':
        problem = this.openService(action.id) ? null : 'That service could not be found.';
        break;
      case 'service/rename':
        this.patchService(action.id, { title: cleanTitle(action.title) });
        break;
      case 'service/date':
        if (isIsoDate(action.date)) this.patchService(action.id, { date: action.date });
        else problem = 'That is not a valid date.';
        break;
      case 'service/duplicate':
        problem = this.duplicate(action.id);
        break;
      case 'service/delete':
        problem = this.deleteService(action.id);
        break;
      case 'timer/clock':
        this.clockOp(action.op, action.minutes);
        break;
      case 'timer/countdown':
        problem = this.countdownOp(action.itemId, action.op);
        break;
      case 'share/start':
        if (!isShareId(action.sourceId)) {
          problem = 'That screen or window cannot be shared.';
          break;
        }
        this.share = {
          sourceId: action.sourceId,
          name: action.name.trim().slice(0, 120) || 'Shared screen',
          audio: action.audio,
          volume: this.share?.volume ?? DEFAULT_SHARE_VOLUME,
          startedAt: this.nowMs()
        };
        // Starting a share also takes it. Blank, logo and clear can still cover it.
        this.presenter = { ...this.presenter, mode: 'share' };
        break;
      case 'share/toggle':
        if (!this.share) {
          problem = 'Nothing is being shared. Choose a screen or window first.';
          break;
        }
        this.presenter = { ...this.presenter, mode: this.presenter.mode === 'share' ? 'live' : 'share' };
        break;
      case 'share/stop':
        this.stopShare();
        break;
      case 'share/audio':
        if (this.share) this.share = { ...this.share, audio: action.audio };
        break;
      case 'share/volume':
        if (this.share) this.share = { ...this.share, volume: clampVolume(action.volume) };
        break;
      case 'share/ended':
        this.stopShare();
        problem = action.reason.trim().slice(0, 200) || 'The shared screen ended.';
        break;
      case 'clearAll':
        // Unlike Clear Slide this never toggles back: it is the "get everything off the screen" button.
        this.presenter = { ...this.presenter, mode: 'clear' };
        this.activePropId = null;
        this.activeMessageId = null;
        if (this.audio) this.audio = { ...this.audio, playing: false, nonce: this.audio.nonce + 1 };
        this.saveSoon();
        break;
      case 'message/show':
        this.activeMessageId = action.id !== null && this.settings.messages.some((m) => m.id === action.id) ? action.id : null;
        break;
      case 'settings/messages': {
        const messages = action.messages
          .map((m) => ({ id: m.id || this.deps.newId(), text: m.text.trim().slice(0, 120) }))
          .filter((m) => m.text !== '')
          .slice(0, 20);
        this.settings = { ...this.settings, messages };
        if (!messages.some((m) => m.id === this.activeMessageId)) this.activeMessageId = null;
        this.saveNow();
        break;
      }
      case 'song/reflow': {
        const record = this.records.get(action.id);
        if (!record) {
          problem = 'That song could not be found.';
          break;
        }
        this.putSong(action.id, record.title, record.source, record.background, action.maxLines === null ? undefined : clampLines(action.maxLines));
        this.afterItemsChange();
        problem = this.takeOrdersNote();
        break;
      }
      case 'settings/chords':
        this.settings = { ...this.settings, showChords: action.show };
        this.saveNow();
        break;
      case 'stagecue/save': {
        const existing = action.cue.id !== '' && this.settings.stageCues.some((c) => c.id === action.cue.id);
        const id = existing ? action.cue.id : this.deps.newId();
        const clean = cleanCue(action.cue, id);
        if (!clean) {
          problem = 'A cue needs some words or a countdown.';
          break;
        }
        if (!existing && this.settings.stageCues.length >= MAX_CUES) {
          problem = 'There are too many cues. Delete one first.';
          break;
        }
        this.settings = { ...this.settings, stageCues: existing ? this.settings.stageCues.map((c) => (c.id === id ? clean : c)) : [...this.settings.stageCues, clean] };
        this.saveNow();
        break;
      }
      case 'stagecue/delete':
        this.settings = { ...this.settings, stageCues: this.settings.stageCues.filter((c) => c.id !== action.id) };
        if (this.activeCue?.id === action.id) this.activeCue = null;
        this.saveNow();
        break;
      case 'stagecue/show': {
        const cue = action.id === null ? undefined : this.settings.stageCues.find((c) => c.id === action.id);
        this.activeCue = cue ? startCue(cue, this.nowMs()) : null;
        break;
      }
      case 'stagecue/now': {
        const clean = cleanCue(action, '');
        if (!clean) {
          problem = 'A cue needs some words or a countdown.';
          break;
        }
        this.activeCue = startCue({ id: null, text: clean.text, mode: clean.mode, minutes: clean.minutes }, this.nowMs());
        break;
      }
      case 'settings/bible':
        if (isTranslationId(action.translation)) {
          this.settings = { ...this.settings, bibleTranslation: action.translation };
          this.saveNow();
        }
        break;
      case 'settings/credit':
        this.settings = { ...this.settings, showCredit: action.show === true };
        this.saveNow();
        break;
      case 'settings/licence':
        this.settings = { ...this.settings, licenceTools: action.on === true };
        this.saveNow();
        break;
      case 'audio/play': {
        const track = this.settings.media.find((m) => m.kind === 'audio' && m.file === action.file);
        if (!track) {
          problem = 'That track could not be found.';
          break;
        }
        this.audio = {
          file: track.file,
          name: track.name,
          durationMs: track.durationMs ?? 0,
          playing: true,
          volume: this.audio?.volume ?? DEFAULT_AUDIO_VOLUME,
          loop: this.audio?.loop ?? false,
          nonce: this.nowMs()
        };
        break;
      }
      case 'audio/toggle':
        if (!this.audio) problem = 'No track is loaded. Choose one in the Audio tab.';
        else this.audio = { ...this.audio, playing: !this.audio.playing };
        break;
      case 'audio/stop':
        // Stopping fades out and goes back to the start of the track.
        if (this.audio) this.audio = { ...this.audio, playing: false, nonce: this.audio.nonce + 1 };
        break;
      case 'audio/volume':
        if (this.audio) this.audio = { ...this.audio, volume: clampVolume(action.volume) };
        break;
      case 'audio/loop':
        if (this.audio) this.audio = { ...this.audio, loop: action.loop };
        break;
      case 'audio/ended':
        if (this.audio) this.audio = { ...this.audio, playing: false, nonce: this.audio.nonce + 1 };
        problem = action.reason === null ? null : action.reason.trim().slice(0, 200) || 'The track could not be played.';
        break;
      case 'audio/device': {
        const device = action.device && action.device.id !== '' ? { id: action.device.id.slice(0, 200), label: action.device.label.slice(0, 200) } : null;
        this.settings = { ...this.settings, audioDevice: device };
        this.saveNow();
        break;
      }
      case 'follow/set':
        this.followInfo = action.on ? { phase: 'loading', message: null } : { phase: 'off', message: null };
        this.followState = START_FOLLOW;
        break;
      case 'xalt/link': {
        if (action.link === null || action.link.trim() === '') {
          this.settings = { ...this.settings, xaltLink: null };
        } else {
          const checked = checkLink(action.link);
          if (!checked.ok) {
            problem = checked.message;
            break;
          }
          this.settings = { ...this.settings, xaltLink: checked.url };
        }
        this.saveNow();
        break;
      }
      case 'xalt/import':
        problem = this.importXalt(action.service);
        break;
      case 'xalt/songs':
        problem = this.addXaltSongs(action.songs, action.toService === true);
        break;
      case 'song/transpose': {
        const record = this.records.get(action.id);
        const steps = Number.isFinite(action.steps) ? Math.round(action.steps) % 12 : 0;
        if (!record) {
          problem = 'That song could not be found.';
          break;
        }
        if (!hasChords(record.source)) {
          problem = 'That song has no chords to move.';
          break;
        }
        if (steps !== 0) {
          this.putSong(action.id, record.title, transposeSource(record.source, steps), record.background, record.maxLines);
          this.afterItemsChange();
          problem = this.takeOrdersNote();
        }
        break;
      }
      case 'song/editSlide':
        problem = this.editSlide(action.itemId, action.sectionIndex, action.slideIndex, action.text);
        break;
      case 'prop/save': {
        const id = action.prop.id !== '' && this.settings.props.some((p) => p.id === action.prop.id) ? action.prop.id : this.deps.newId();
        const clean = cleanProp(action.prop, id, isPictureName);
        if (!clean) {
          problem = 'That prop needs some words (or a picture for a logo).';
          break;
        }
        const exists = this.settings.props.some((p) => p.id === id);
        if (!exists && this.settings.props.length >= MAX_PROPS) {
          problem = 'There are too many props. Delete one first.';
          break;
        }
        this.settings = { ...this.settings, props: exists ? this.settings.props.map((p) => (p.id === id ? clean : p)) : [...this.settings.props, clean] };
        this.saveNow();
        break;
      }
      case 'prop/delete':
        this.settings = { ...this.settings, props: this.settings.props.filter((p) => p.id !== action.id) };
        if (this.activePropId === action.id) this.activePropId = null;
        this.saveNow();
        break;
      case 'prop/show':
        this.activePropId = action.id !== null && this.settings.props.some((p) => p.id === action.id) ? action.id : null;
        break;
      case 'media/remove':
        if (this.audio?.file === action.file) this.audio = null;
        this.settings = { ...this.settings, media: this.settings.media.filter((m) => m.file !== action.file) };
        this.saveNow();
        break;
      case 'settings/welcome':
        this.settings = {
          ...this.settings,
          welcome: {
            text: action.welcome.text.slice(0, 400),
            image: action.welcome.image !== null && isPictureName(action.welcome.image) ? action.welcome.image : null
          }
        };
        this.decks = new WeakMap();
        this.saveNow();
        break;
      case 'settings/background': {
        // A background that is not well formed is ignored, not turned into the built-in one.
        const clean = this.cleanBackground(action.background);
        if (clean) {
          this.settings = { ...this.settings, defaultBackground: clean };
          this.saveNow();
        } else {
          problem = 'That background could not be used.';
        }
        break;
      }
    }
    if (before && this.changedSince(before)) this.pushUndo(before);
    this.onChange();
    return problem;
  }

  /** Adds a song from a file. A title in the text wins; otherwise `fallbackTitle` is used. */
  importSource(source: string, fallbackTitle: string): string | null {
    const parsed = parseSong(source);
    const title = parsed.title === UNTITLED ? fallbackTitle : parsed.title;
    const before = this.captureHistory();
    const problem = this.saveSong(null, title, source, null);
    if (problem === null) {
      if (this.changedSince(before)) this.pushUndo(before);
      this.onChange();
    }
    return problem;
  }

  /** Everything that may name a media file (library, services, settings, what is playing, undo history) as one piece of text. */
  mediaReferences(): string {
    const history = [...this.undoStack, ...this.redoStack].map((h) => ({ records: [...h.records.values()], items: h.items }));
    return JSON.stringify([this.toStored(), history, this.audio, this.share]);
  }

  /** Writes everything now, and cancels any pending delayed write. */
  flush(): void {
    this.saveNow();
  }

  // ---- undo and redo ----

  private captureHistory(): HistoryEntry {
    return { records: new Map(this.records), serviceId: this.currentId, items: this.items() };
  }

  private changedSince(before: HistoryEntry): boolean {
    if (before.serviceId !== this.currentId || before.items !== this.items()) return true;
    if (before.records.size !== this.records.size) return true;
    for (const [id, record] of this.records) if (before.records.get(id) !== record) return true;
    return false;
  }

  private pushUndo(entry: HistoryEntry): void {
    this.undoStack.push(entry);
    if (this.undoStack.length > HISTORY_LIMIT) this.undoStack.shift();
    this.redoStack = [];
  }

  private restore(entry: HistoryEntry): void {
    this.songs.clear();
    this.records = new Map();
    for (const [id, r] of entry.records) this.putSong(id, r.title, r.source, r.background, r.maxLines);
    if (entry.serviceId === this.currentId) this.replaceCurrent({ items: [...entry.items] });
    this.afterItemsChange();
  }

  private undo(): string | null {
    const entry = this.undoStack.pop();
    if (!entry) return 'Nothing to undo.';
    if (entry.serviceId !== this.currentId) {
      this.undoStack = [];
      this.redoStack = [];
      return 'That change belongs to a different service, so it cannot be undone from here.';
    }
    this.redoStack.push(this.captureHistory());
    this.restore(entry);
    this.onChange();
    return null;
  }

  private redo(): string | null {
    const entry = this.redoStack.pop();
    if (!entry) return 'Nothing to redo.';
    if (entry.serviceId !== this.currentId) {
      this.undoStack = [];
      this.redoStack = [];
      return 'That change belongs to a different service, so it cannot be redone from here.';
    }
    this.undoStack.push(this.captureHistory());
    this.restore(entry);
    this.onChange();
    return null;
  }

  private clearHistory(): void {
    this.undoStack = [];
    this.redoStack = [];
  }

  // ---- internals ----

  /** Only accepts backgrounds that are well formed (colours, picture names). */
  private cleanBackground(bg: Background | null): Background | null {
    if (!bg) return null;
    if (bg.kind === 'image') return isPictureName(bg.file) ? bg : null;
    if (bg.kind === 'video') {
      return isMediaName(bg.file) && isVideoName(bg.file) && (bg.poster === null || isPictureName(bg.poster)) ? bg : null;
    }
    const ok = (c: string): boolean => /^#[0-9a-fA-F]{6}$/.test(c);
    if (bg.kind === 'color') return ok(bg.color) ? bg : null;
    return ok(bg.from) && ok(bg.to) ? bg : null;
  }

  private putSong(id: string, title: string, source: string, background?: Background, maxLines?: number): Song {
    const parsed = parseSong(source, { title, ...(maxLines !== undefined ? { maxLinesPerSlide: maxLines } : {}) });
    const song: Song = {
      id,
      title: parsed.title,
      author: parsed.author,
      key: parsed.key,
      ...(parsed.ccli ? { ccli: parsed.ccli } : {}),
      ...(parsed.copyright ? { copyright: parsed.copyright } : {}),
      source,
      sections: parsed.sections,
      ...(background ? { background } : {}),
      ...(maxLines !== undefined ? { maxLines } : {})
    };
    this.songs.set(id, song);
    this.records.set(id, {
      title: song.title,
      source,
      ...(background ? { background } : {}),
      ...(maxLines !== undefined ? { maxLines } : {})
    });
    if (this.dropStaleOrders(id)) this.ordersReset = true;
    return song;
  }

  /**
   * A custom slide order is a list of positions in the song's slides. When the song's slides change (its words, or
   * Reflow) those positions point at the wrong slides, so the order is dropped. Returns true if any was.
   */
  private dropStaleOrders(songId: string): boolean {
    const song = this.songs.get(songId);
    if (!song) return false;
    const total = slideCount(song);
    let dropped = false;
    this.services = this.services.map((s) => {
      let here = false;
      const items = s.items.map((item) => {
        if (item.kind !== 'song' || item.songId !== songId || item.order === undefined || item.orderOf === undefined || item.orderOf === total) return item;
        here = true;
        return setOrder([item], item.id, null)[0] ?? item;
      });
      if (here) dropped = true;
      return here ? { ...s, items } : s;
    });
    return dropped;
  }

  private ordersReset = false;

  /** A message for the screen when a custom slide order had to be reset because the song changed. */
  private takeOrdersNote(): string | null {
    if (!this.ordersReset) return null;
    this.ordersReset = false;
    return 'The slides of that song changed, so its custom slide order in your services was reset to the song\u2019s own order.';
  }

  private saveSong(id: string | null, title: string, source: string, background: Background | null): string | null {
    const parsed = parseSong(source, { title });
    if (parsed.sections.length === 0) return 'That song has no lyrics, so it was not saved.';
    const songId = id !== null && this.songs.has(id) ? id : this.deps.newId();
    this.putSong(songId, title, source, this.cleanBackground(background) ?? undefined, this.records.get(songId)?.maxLines);
    this.afterItemsChange();
    return this.takeOrdersNote();
  }

  /**
   * Builds (or rebuilds) the service a Xalt setlist describes. A service with the same name and date is
   * reused, so fetching again does not make copies. Songs already in the library are kept as they are.
   */
  private importXalt(raw: XaltService): string | null {
    const checked = parseFeed({ version: XALT_FEED_VERSION, services: [raw] });
    const service = checked.ok ? checked.feed.services[0] : undefined;
    if (!service) return 'That service from Xalt could not be read.';
    const plan = planService(service);
    if (plan.items.length === 0) return 'That service has no songs or items yet.';
    const existing = this.services.find((s) => s.title === cleanTitle(plan.title) && s.date === plan.date);
    this.openService((existing ?? this.addService(cleanTitle(plan.title), plan.date)).id);
    let items: SetlistItem[] = [];
    for (const planned of plan.items) {
      const id = this.deps.newId();
      if (planned.type === 'song') {
        const wanted = songKey(planned.title);
        let songId = [...this.songs.values()].find((s) => songKey(s.title) === wanted)?.id;
        if (songId === undefined) {
          if (parseSong(planned.source, { title: planned.title }).sections.length === 0) continue;
          songId = this.deps.newId();
          this.putSong(songId, planned.title, planned.source);
        }
        items = addSong(items, songId, id);
      } else {
        items = addDraft(items, planned.draft, id);
      }
      if (planned.cue !== '') items = setCue(items, id, planned.cue);
    }
    if (items.length === 0) return 'None of the songs in that service had words to show.';
    this.setItems(items);
    return null;
  }

  /**
   * Adds songs from the Xalt library. A song already in the library (same title) is kept exactly as it is and never
   * overwritten. With `toService`, every one of them is also added to the open service.
   */
  private addXaltSongs(raw: readonly unknown[], toService: boolean): string | null {
    if (!Array.isArray(raw) || raw.length > 200) return 'That is too many songs to add at once.';
    let items: SetlistItem[] = [...this.items()];
    let added = 0;
    for (const entry of raw) {
      const song = cleanXaltSong(entry);
      if (!song) continue;
      const wanted = songKey(song.title);
      let songId = [...this.songs.values()].find((s) => songKey(s.title) === wanted)?.id;
      if (songId === undefined) {
        const source = songSource(song);
        if (parseSong(source, { title: song.title }).sections.length === 0) continue;
        songId = this.deps.newId();
        this.putSong(songId, song.title, source);
      }
      added++;
      if (toService) items = addSong(items, songId, this.deps.newId());
    }
    if (added === 0) return 'None of those songs had words to add.';
    if (toService) this.setItems(items);
    else this.afterItemsChange();
    return null;
  }

  /** Changes the words of one slide, in the song itself, so it is kept in the library. */
  private editSlide(itemId: string, sectionIndex: number, slideIndex: number, text: unknown): string | null {
    if (typeof text !== 'string' || text.length > 2000) return 'That text is too long.';
    const item = this.items().find((i) => i.id === itemId);
    if (!item || item.kind !== 'song') return 'Only the words of a song can be edited here.';
    const song = this.songs.get(item.songId);
    const slide = song?.sections[sectionIndex]?.slides[slideIndex];
    if (!song || !slide?.src) return 'That slide cannot be edited here.';
    const next = replaceSlideText(song.source, slide.src, text);
    if (next === null) return 'A slide cannot be empty. Remove it from the service instead.';
    if (next === song.source) return null;
    const record = this.records.get(song.id);
    if (parseSong(next, { title: song.title }).sections.length === 0) return 'That change would leave the song with no words.';
    this.putSong(song.id, record?.title ?? song.title, next, record?.background, record?.maxLines);
    this.afterItemsChange();
    return this.takeOrdersNote();
  }

  private moveSlide(itemId: string, from: number, to: number): string | null {
    return this.changeOrder(itemId, (order, total) => moveInOrder(order, total, from, to));
  }

  /** Changes the arranged slide order of a song item for this service. */
  private changeOrder(
    itemId: string,
    change: (order: readonly number[] | undefined, total: number) => number[] | null
  ): string | null {
    const item = this.items().find((i) => i.id === itemId);
    if (!item || item.kind !== 'song') return 'Only song slides can be rearranged.';
    const song = this.songs.get(item.songId);
    if (!song) return 'That song could not be found.';
    const total = slideCount(song);
    const order = change(item.order, total);
    if (order) {
      // Putting every slide back in its own place means there is no custom order any more.
      const original = order.length === total && order.every((value, index) => value === index);
      this.setItems(setOrder(this.items(), itemId, original ? null : order, total));
    }
    return null;
  }

  /** Ends a share. If it was on the screen, the slide comes back. */
  private stopShare(): void {
    this.share = null;
    if (this.presenter.mode === 'share') this.presenter = { ...this.presenter, mode: 'live' };
  }

  // ---- timers ----

  private patchTimers(fn: (t: ServiceTimers) => ServiceTimers): void {
    this.patchService(this.currentId, { timers: fn(this.current().timers) }, false);
    this.saveNow();
  }

  private clockOp(op: 'start' | 'pause' | 'reset' | 'planned', minutes: number | undefined): void {
    const now = this.nowMs();
    this.patchTimers((t) => ({
      ...t,
      clock:
        op === 'start'
          ? startClock(t.clock, now)
          : op === 'pause'
            ? pauseClock(t.clock, now)
            : op === 'reset'
              ? resetClock(t.clock)
              : setPlanned(t.clock, minutes ?? t.clock.plannedMin)
    }));
  }

  private countdownOp(itemId: string, op: 'start' | 'pause' | 'reset'): string | null {
    const item = this.items().find((i) => i.id === itemId);
    if (!item || item.kind !== 'countdown') return 'That countdown could not be found.';
    const totalMs = item.minutes * 60000;
    const now = this.nowMs();
    this.patchTimers((t) => {
      const state = t.countdowns[itemId];
      const next = op === 'start' ? startCountdown(state, totalMs, now) : op === 'pause' ? pauseCountdown(state, totalMs, now) : resetCountdown(totalMs);
      return { ...t, countdowns: { ...t.countdowns, [itemId]: next } };
    });
    return null;
  }

  /** The service clock starts by itself the first time a slide goes live. */
  private maybeStartClock(): void {
    if (this.presenter.mode === 'live' && clockUntouched(this.current().timers.clock)) {
      const now = this.nowMs();
      this.patchService(this.currentId, { timers: { ...this.current().timers, clock: startClock(this.current().timers.clock, now) } }, false);
    }
  }

  // ---- services ----

  private replaceCurrent(patch: Partial<Pick<ServiceRecord, 'title' | 'items' | 'date' | 'timers'>>): void {
    this.patchService(this.currentId, patch, false);
  }

  private patchService(id: string, patch: Partial<Pick<ServiceRecord, 'title' | 'items' | 'date' | 'timers'>>, save = true): void {
    this.services = this.services.map((s) => (s.id === id ? { ...s, ...patch } : s));
    if (save) this.saveNow();
  }

  private setItems(items: SetlistItem[]): void {
    this.replaceCurrent({ items });
    this.afterItemsChange();
  }

  private afterItemsChange(): void {
    this.decks = new WeakMap();
    this.presenter = reconcile(this.presenter, this.items(), this.lookup);
    this.saveNow();
  }

  private addService(title: string, date: string): ServiceRecord {
    const service = newService(this.deps.newId(), title, isIsoDate(date) ? date : this.today());
    this.services = [...this.services, service];
    return service;
  }

  /** Switches to another service. Remembers where the current one was left. */
  private openService(id: string): boolean {
    if (!this.services.some((s) => s.id === id)) return false;
    this.stashCursor();
    this.currentId = id;
    this.activeMessageId = null;
    this.clearHistory();
    this.decks = new WeakMap();
    this.presenter = reconcile({ cursor: this.current().cursor, mode: 'logo' }, this.items(), this.lookup);
    this.saveNow();
    return true;
  }

  private duplicate(id: string): string | null {
    const source = this.services.find((s) => s.id === id);
    if (!source) return 'That service could not be found.';
    const copy = duplicateService(source, this.deps.newId(), source.date, this.deps.newId);
    this.services = [...this.services, { ...copy, cursor: START_CURSOR }];
    this.saveNow();
    return null;
  }

  private deleteService(id: string): string | null {
    if (this.services.length <= 1) return 'You need at least one service, so the last one cannot be deleted.';
    if (!this.services.some((s) => s.id === id)) return 'That service could not be found.';
    const wasCurrent = id === this.currentId;
    this.services = this.services.filter((s) => s.id !== id);
    if (wasCurrent) {
      const next = summarise(this.services)[0];
      this.currentId = next?.id ?? this.services[0]?.id ?? '';
      this.clearHistory();
      this.decks = new WeakMap();
      this.presenter = reconcile({ cursor: this.current().cursor, mode: 'logo' }, this.items(), this.lookup);
    }
    this.saveNow();
    return null;
  }

  /**
   * Notes that the song on screen has been shown today, for the licence report. Only a song that is really live
   * counts: Blank, Logo, Clear and Share do not.
   */
  private recordUsage(): void {
    if (!this.settings.licenceTools || this.presenter.mode !== 'live') return;
    const item = this.items()[this.presenter.cursor.itemIndex];
    if (!item || item.kind !== 'song') return;
    const song = this.songs.get(item.songId);
    if (!song) return;
    const usage = addUsage(this.settings.usage, {
      day: this.today(),
      songId: song.id,
      title: song.title,
      writer: song.author,
      ccli: song.ccli ?? null,
      copyright: song.copyright ?? null
    });
    if (usage !== this.settings.usage) {
      this.settings = { ...this.settings, usage };
      this.saveSoon();
    }
  }

  private stashCursor(): void {
    this.services = this.services.map((s) => (s.id === this.currentId ? { ...s, cursor: this.presenter.cursor } : s));
  }

  private toStored(): StoredData {
    this.stashCursor();
    const songs: StoredSong[] = [...this.records.entries()].map(([id, s]) => ({
      id,
      title: s.title,
      source: s.source,
      ...(s.background ? { background: s.background } : {}),
      ...(s.maxLines !== undefined ? { maxLines: s.maxLines } : {})
    }));
    return { songs, services: this.services, currentServiceId: this.currentId, settings: this.settings };
  }

  private saveNow(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    try {
      this.persistence.save(this.toStored());
    } catch (error) {
      // A failed save must never stop the service. The next change tries again.
      console.error('Could not save library', error);
    }
  }

  private saveSoon(): void {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => this.saveNow(), 1000);
  }
}

export { anyRunning };
