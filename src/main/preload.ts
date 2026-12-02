import { contextBridge, ipcRenderer } from 'electron';
import { CHANNELS } from '../core/ipc';
import type { AppAction, EditableSong, XPApi } from '../core/ipc';
import type { AppSnapshot, SlideView } from '../core/types';

function subscribe<T>(channel: string, callback: (value: T) => void): () => void {
  const listener = (_event: Electron.IpcRendererEvent, value: T): void => callback(value);
  ipcRenderer.on(channel, listener);
  return () => {
    ipcRenderer.removeListener(channel, listener);
  };
}

const api: XPApi = {
  getSnapshot: () => ipcRenderer.invoke(CHANNELS.getSnapshot) as Promise<AppSnapshot>,
  onSnapshot: (callback) => subscribe<AppSnapshot>(CHANNELS.snapshot, callback),
  dispatch: (action: AppAction) => ipcRenderer.send(CHANNELS.dispatch, action),
  getSong: (id) => ipcRenderer.invoke(CHANNELS.getSong, id) as Promise<EditableSong | null>,
  importFiles: () => ipcRenderer.invoke(CHANNELS.importFiles) as Promise<number>,
  openProjector: (displayId) => ipcRenderer.send(CHANNELS.openProjector, displayId),
  closeProjector: () => ipcRenderer.send(CHANNELS.closeProjector),
  getProjectorView: () => ipcRenderer.invoke(CHANNELS.getProjectorView) as Promise<SlideView>,
  onProjectorView: (callback) => subscribe<SlideView>(CHANNELS.projectorView, callback)
};

contextBridge.exposeInMainWorld('xp', api);
