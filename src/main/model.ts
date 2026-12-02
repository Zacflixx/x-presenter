import { deckOf } from '../core/decks';
import type { AppAction, EditableSong } from '../core/ipc';
import { parseSong, UNTITLED } from '../core/parser';
import { applyPresenterCommand, initialPresenter, reconcile } from '../core/presenter';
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
import { addDraft, addSong, moveItem, removeItem, removeSong, setCue, updateItem } from '../core/setlist';
import { DEFAULT_BACKGROUND } from '../core/style';
import type {
  AppSettings,
  Background,
  OperatorView,
  ServiceSummary,
  SetlistItem,
  SlideView,
  Song,
  SongSummary,
  StageView
} from '../core/types';
import { buildOperatorView, buildProjectorView, buildStageView } from '../core/view';
import type { ViewExtras } from '../core/view';
import { DEFAULT_REMOTE_PORT } from './persistence';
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
}

const MEDIA_NAME = /^[a-z0-9-]+\.(png|jpg)$/;

/**
 * The single source of truth for songs, services and what is on screen.
 * It has no Electron imports, so it can be tested with an in-memory Persistence.
 */
export class AppModel {
  private readonly songs = new Map<string, Song>();
  private readonly records = new Map<string, SongRecord>();
  private services: ServiceRecord[] = [];
  private currentId = '';
  private presenter: PresenterState = initialPresenter();
  private settings: StoredSettings;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private decks = new WeakMap<SetlistItem, Song | null>();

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
      for (const s of stored.songs) this.putSong(s.id, s.title, s.source, s.background);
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
        defaultBackground: DEFAULT_BACKGROUND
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

  private current(): ServiceRecord {
    const found = this.services.find((s) => s.id === this.currentId) ?? this.services[0];
    if (!found) throw new Error('No service');
    return found;
  }

  private items(): readonly SetlistItem[] {
    return this.current().items;
  }

  private extras(): ViewExtras {
    return { welcome: this.settings.welcome, defaultBackground: this.settings.defaultBackground };
  }

  appSettings(): AppSettings {
    return { welcome: this.settings.welcome, defaultBackground: this.settings.defaultBackground };
  }

  snapshot(): ModelSnapshot {
    const songs: SongSummary[] = [...this.songs.values()]
      .map((s) => ({ id: s.id, title: s.title, author: s.author, sectionCount: s.sections.length }))
      .sort((a, b) => a.title.localeCompare(b.title, 'en-GB', { sensitivity: 'base' }));
    return {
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

  projectorView(): SlideView {
    return buildProjectorView(this.presenter, this.items(), this.lookup, this.extras());
  }

  stageView(): StageView {
    return buildStageView(this.operatorView());
  }

  getEditable(id: string): EditableSong | null {
    const s = this.records.get(id);
    return s ? { id, title: s.title, source: s.source, background: s.background ?? null } : null;
  }

  getItem(itemId: string): SetlistItem | null {
    return this.items().find((i) => i.id === itemId) ?? null;
  }

  getSettings(): StoredSettings {
    return this.settings;
  }

  // ---- changing ----

  setScreenSetting(name: 'projector' | 'stage', screen: StoredScreen | null): void {
    this.settings = { ...this.settings, [name]: screen };
    this.saveNow();
  }

  /** Applies an action. Returns a short message if it could not be done, otherwise null. */
  dispatch(action: AppAction): string | null {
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
        this.saveSoon();
        break;
      case 'song/save':
        problem = this.saveSong(action.id, action.title, action.source, action.background);
        break;
      case 'song/delete':
        this.songs.delete(action.id);
        this.records.delete(action.id);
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
      case 'settings/welcome':
        this.settings = {
          ...this.settings,
          welcome: {
            text: action.welcome.text.slice(0, 400),
            image: action.welcome.image !== null && MEDIA_NAME.test(action.welcome.image) ? action.welcome.image : null
          }
        };
        this.decks = new WeakMap();
        this.saveNow();
        break;
      case 'settings/background':
        this.settings = {
          ...this.settings,
          defaultBackground: this.cleanBackground(action.background) ?? DEFAULT_BACKGROUND
        };
        this.saveNow();
        break;
    }
    this.onChange();
    return problem;
  }

  /** Adds a song from a file. A title in the text wins; otherwise the file name is used. */
  importSource(source: string, fallbackTitle: string): string | null {
    const parsed = parseSong(source);
    const title = parsed.title === UNTITLED ? fallbackTitle : parsed.title;
    const problem = this.saveSong(null, title, source, null);
    if (problem === null) this.onChange();
    return problem;
  }

  /** Writes everything now, and cancels any pending delayed write. */
  flush(): void {
    this.saveNow();
  }

  // ---- internals ----

  /** Only accepts backgrounds that are well formed (colours, picture names). */
  private cleanBackground(bg: Background | null): Background | null {
    if (!bg) return null;
    if (bg.kind === 'image') return MEDIA_NAME.test(bg.file) ? bg : null;
    const ok = (c: string): boolean => /^#[0-9a-fA-F]{6}$/.test(c);
    if (bg.kind === 'color') return ok(bg.color) ? bg : null;
    return ok(bg.from) && ok(bg.to) ? bg : null;
  }

  private putSong(id: string, title: string, source: string, background?: Background): Song {
    const parsed = parseSong(source, { title });
    const song: Song = {
      id,
      title: parsed.title,
      author: parsed.author,
      key: parsed.key,
      source,
      sections: parsed.sections,
      ...(background ? { background } : {})
    };
    this.songs.set(id, song);
    this.records.set(id, { title: song.title, source, ...(background ? { background } : {}) });
    return song;
  }

  private saveSong(id: string | null, title: string, source: string, background: Background | null): string | null {
    const parsed = parseSong(source, { title });
    if (parsed.sections.length === 0) return 'That song has no lyrics, so it was not saved.';
    const songId = id !== null && this.songs.has(id) ? id : this.deps.newId();
    this.putSong(songId, title, source, this.cleanBackground(background) ?? undefined);
    this.afterItemsChange();
    return null;
  }

  private replaceCurrent(patch: Partial<Pick<ServiceRecord, 'title' | 'items' | 'date'>>): void {
    this.patchService(this.currentId, patch, false);
  }

  private patchService(id: string, patch: Partial<Pick<ServiceRecord, 'title' | 'items' | 'date'>>, save = true): void {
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
    this.decks = new WeakMap();
    this.presenter = reconcile({ cursor: this.current().cursor, mode: 'logo' }, this.items(), this.lookup);
    this.saveNow();
    return true;
  }

  private duplicate(id: string): string | null {
    const source = this.services.find((s) => s.id === id);
    if (!source) return 'That service could not be found.';
    const base = id === this.currentId ? { ...source, cursor: this.presenter.cursor } : source;
    const copy = duplicateService(base, this.deps.newId(), source.date, this.deps.newId);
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
      this.decks = new WeakMap();
      this.presenter = reconcile({ cursor: this.current().cursor, mode: 'logo' }, this.items(), this.lookup);
    }
    this.saveNow();
    return null;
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
      ...(s.background ? { background: s.background } : {})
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
