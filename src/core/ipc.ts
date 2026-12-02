import type { PresenterCommand } from './presenter';
import type { AppSnapshot, SlideView } from './types';

/** Names of the messages between the windows and the main process. */
export const CHANNELS = {
  getSnapshot: 'xp:get-snapshot',
  snapshot: 'xp:snapshot',
  dispatch: 'xp:dispatch',
  getSong: 'xp:get-song',
  importFiles: 'xp:import-files',
  openProjector: 'xp:open-projector',
  closeProjector: 'xp:close-projector',
  getProjectorView: 'xp:get-projector-view',
  projectorView: 'xp:projector-view'
} as const;

/** Everything the operator window can ask the app to do. */
export type AppAction =
  | PresenterCommand
  | { readonly type: 'song/save'; readonly id: string | null; readonly title: string; readonly source: string }
  | { readonly type: 'song/delete'; readonly id: string }
  | { readonly type: 'setlist/add'; readonly songId: string }
  | { readonly type: 'setlist/remove'; readonly itemId: string }
  | { readonly type: 'setlist/move'; readonly itemId: string; readonly delta: -1 | 1 }
  | { readonly type: 'setlist/clear' }
  | { readonly type: 'setlist/cue'; readonly itemId: string; readonly cue: string }
  | { readonly type: 'service/title'; readonly title: string };

export interface EditableSong {
  readonly id: string;
  readonly title: string;
  readonly source: string;
}

/** The API the preload script exposes to the windows as window.xp. */
export interface XPApi {
  getSnapshot(): Promise<AppSnapshot>;
  onSnapshot(callback: (snapshot: AppSnapshot) => void): () => void;
  dispatch(action: AppAction): void;
  getSong(id: string): Promise<EditableSong | null>;
  /** Opens a file picker and imports the chosen files. Resolves with how many songs were added. */
  importFiles(): Promise<number>;
  openProjector(displayId: number): void;
  closeProjector(): void;
  getProjectorView(): Promise<SlideView>;
  onProjectorView(callback: (view: SlideView) => void): () => void;
}
