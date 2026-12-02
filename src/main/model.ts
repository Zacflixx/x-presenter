import { applyPresenterCommand, initialPresenter, reconcile } from '../core/presenter';
import type { PresenterState } from '../core/presenter';
import { parseSong, UNTITLED } from '../core/parser';
import { addSong, moveItem, removeItem, removeSong, setCue } from '../core/setlist';
import type { AppAction, EditableSong } from '../core/ipc';
import type { OperatorView, SetlistItem, SlideView, Song, SongSummary } from '../core/types';
import { buildOperatorView, buildProjectorView } from '../core/view';
import { DEFAULT_REMOTE_PORT, DEFAULT_SERVICE_TITLE } from './persistence';
import type { Persistence, StoredData, StoredProjector, StoredSettings } from './persistence';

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

export interface ModelSnapshot {
  readonly serviceTitle: string;
  readonly songs: readonly SongSummary[];
  readonly operator: OperatorView;
}

/**
 * The single source of truth for songs, setlist and what is on screen.
 * It has no Electron imports, so it can be tested with an in-memory Persistence.
 */
export class AppModel {
  private readonly songs = new Map<string, Song>();
  private readonly sources = new Map<string, { title: string; source: string }>();
  private setlist: SetlistItem[] = [];
  private presenter: PresenterState = initialPresenter();
  private settings: StoredSettings;
  private serviceTitle = DEFAULT_SERVICE_TITLE;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;

  readonly lookup = (id: string): Song | undefined => this.songs.get(id);

  constructor(
    private readonly persistence: Persistence,
    private readonly newId: () => string,
    private readonly newToken: () => string,
    private readonly onChange: () => void
  ) {
    const stored = persistence.load();
    if (stored) {
      for (const s of stored.songs) this.putSong(s.id, s.title, s.source);
      this.setlist = stored.setlist.filter((i) => this.songs.has(i.songId));
      // Resume where the service was, but always start on the logo so nothing shows by surprise.
      this.presenter = reconcile({ cursor: stored.cursor, mode: 'logo' }, this.setlist, this.lookup);
      this.settings = stored.settings;
      this.serviceTitle = stored.serviceTitle;
    } else {
      this.settings = { projector: null, remoteToken: newToken(), remotePort: DEFAULT_REMOTE_PORT };
      const sample = this.putSong(newId(), 'Amazing Grace', SAMPLE_SOURCE);
      this.setlist = addSong([], sample.id, newId());
      this.saveNow();
    }
  }

  // ---- reading ----

  snapshot(): ModelSnapshot {
    const songs: SongSummary[] = [...this.songs.values()]
      .map((s) => ({ id: s.id, title: s.title, author: s.author, sectionCount: s.sections.length }))
      .sort((a, b) => a.title.localeCompare(b.title, 'en-GB', { sensitivity: 'base' }));
    return { serviceTitle: this.serviceTitle, songs, operator: this.operatorView() };
  }

  operatorView(): OperatorView {
    return buildOperatorView(this.presenter, this.setlist, this.lookup);
  }

  projectorView(): SlideView {
    return buildProjectorView(this.presenter, this.setlist, this.lookup);
  }

  getEditable(id: string): EditableSong | null {
    const s = this.sources.get(id);
    return s ? { id, title: s.title, source: s.source } : null;
  }

  getSettings(): StoredSettings {
    return this.settings;
  }

  // ---- changing ----

  setProjectorSetting(projector: StoredProjector | null): void {
    this.settings = { ...this.settings, projector };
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
        this.presenter = applyPresenterCommand(this.presenter, action, this.setlist, this.lookup);
        this.saveSoon();
        break;
      case 'song/save':
        problem = this.saveSong(action.id, action.title, action.source);
        break;
      case 'song/delete':
        this.songs.delete(action.id);
        this.sources.delete(action.id);
        this.setlist = removeSong(this.setlist, action.id);
        this.afterLibraryChange();
        break;
      case 'setlist/add':
        if (this.songs.has(action.songId)) {
          this.setlist = addSong(this.setlist, action.songId, this.newId());
          this.afterLibraryChange();
        }
        break;
      case 'setlist/remove':
        this.setlist = removeItem(this.setlist, action.itemId);
        this.afterLibraryChange();
        break;
      case 'setlist/move':
        this.setlist = moveItem(this.setlist, action.itemId, action.delta);
        this.afterLibraryChange();
        break;
      case 'setlist/clear':
        this.setlist = [];
        this.afterLibraryChange();
        break;
      case 'setlist/cue':
        this.setlist = setCue(this.setlist, action.itemId, action.cue);
        this.saveNow();
        break;
      case 'service/title':
        this.serviceTitle = action.title.trim().slice(0, 80) || DEFAULT_SERVICE_TITLE;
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
    const problem = this.saveSong(null, title, source);
    if (problem === null) this.onChange();
    return problem;
  }

  /** Writes everything now, and cancels any pending delayed write. */
  flush(): void {
    this.saveNow();
  }

  // ---- internals ----

  private putSong(id: string, title: string, source: string): Song {
    const parsed = parseSong(source, { title });
    const song: Song = {
      id,
      title: parsed.title,
      author: parsed.author,
      key: parsed.key,
      source,
      sections: parsed.sections
    };
    this.songs.set(id, song);
    this.sources.set(id, { title: song.title, source });
    return song;
  }

  private saveSong(id: string | null, title: string, source: string): string | null {
    const parsed = parseSong(source, { title });
    if (parsed.sections.length === 0) return 'That song has no lyrics, so it was not saved.';
    const songId = id !== null && this.songs.has(id) ? id : this.newId();
    this.putSong(songId, title, source);
    this.afterLibraryChange();
    return null;
  }

  private afterLibraryChange(): void {
    this.presenter = reconcile(this.presenter, this.setlist, this.lookup);
    this.saveNow();
  }

  private toStored(): StoredData {
    return {
      songs: [...this.sources.entries()].map(([id, s]) => ({ id, title: s.title, source: s.source })),
      setlist: this.setlist,
      cursor: this.presenter.cursor,
      serviceTitle: this.serviceTitle,
      settings: this.settings
    };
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
