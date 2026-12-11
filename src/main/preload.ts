import { contextBridge, ipcRenderer } from 'electron';
import { CHANNELS } from '../core/ipc';
import type { AppAction, AudioProgress, EditableSong, MediaTidy, MenuCommand, OutputName, XPApi } from '../core/ipc';
import type { PassageResult } from '../core/bible';
import type { ReportRow } from '../core/licence';
import type { FeedResult } from '../core/xalt';
import type { Reply, XaltLibrarySong, XaltServiceSummary } from '../core/xaltApi';
import type { AppSnapshot, AudioDevice, FollowStatus, AudioStatus, MediaRef, SetlistItem, ShareSource, ShareStatus, SlideView, StageView } from '../core/types';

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
  getItem: (itemId) => ipcRenderer.invoke(CHANNELS.getItem, itemId) as Promise<SetlistItem | null>,
  importFiles: () => ipcRenderer.invoke(CHANNELS.importFiles) as Promise<number>,
  importSlides: () => ipcRenderer.invoke(CHANNELS.importSlides) as Promise<void>,
  pickImage: () => ipcRenderer.invoke(CHANNELS.pickImage) as Promise<MediaRef | null>,
  pickVideo: () => ipcRenderer.invoke(CHANNELS.pickVideo) as Promise<MediaRef | null>,
  tidyMedia: (remove: boolean) => ipcRenderer.invoke(CHANNELS.tidyMedia, remove) as Promise<MediaTidy>,
  openOutput: (name: OutputName, displayId) => ipcRenderer.send(CHANNELS.openOutput, name, displayId),
  closeOutput: (name: OutputName) => ipcRenderer.send(CHANNELS.closeOutput, name),
  setOutputFullscreen: (name: OutputName, on: boolean) => ipcRenderer.send(CHANNELS.setOutputFullscreen, name, on),
  getProjectorView: () => ipcRenderer.invoke(CHANNELS.getProjectorView) as Promise<SlideView>,
  onProjectorView: (callback) => subscribe<SlideView>(CHANNELS.projectorView, callback),
  getStageView: () => ipcRenderer.invoke(CHANNELS.getStageView) as Promise<StageView>,
  onStageView: (callback) => subscribe<StageView>(CHANNELS.stageView, callback),
  onMenu: (callback) => subscribe<MenuCommand>(CHANNELS.menu, callback),
  fetchXalt: () => ipcRenderer.invoke(CHANNELS.fetchXalt) as Promise<FeedResult>,
  lookupBible: (reference, translation) => ipcRenderer.invoke(CHANNELS.bibleLookup, reference, translation) as Promise<PassageResult>,
  xaltConnectStart: () => ipcRenderer.invoke(CHANNELS.xaltConnectStart) as Promise<void>,
  xaltConnectCancel: () => ipcRenderer.invoke(CHANNELS.xaltConnectCancel) as Promise<void>,
  xaltSignOut: () => ipcRenderer.invoke(CHANNELS.xaltSignOut) as Promise<void>,
  xaltServices: () => ipcRenderer.invoke(CHANNELS.xaltServices) as Promise<Reply<readonly XaltServiceSummary[]>>,
  xaltImportService: (id) => ipcRenderer.invoke(CHANNELS.xaltImportService, id) as Promise<Reply<string>>,
  xaltSongs: () => ipcRenderer.invoke(CHANNELS.xaltSongs) as Promise<Reply<readonly XaltLibrarySong[]>>,
  xaltAddSongs: (items, toService) => ipcRenderer.invoke(CHANNELS.xaltAddSongs, items, toService) as Promise<Reply<string>>,
  getLicenceReport: (from, to) => ipcRenderer.invoke(CHANNELS.getLicenceReport, from, to) as Promise<readonly ReportRow[]>,
  saveTextFile: (suggestedName, text) => ipcRenderer.invoke(CHANNELS.saveTextFile, suggestedName, text) as Promise<boolean>,
  listShareSources: () => ipcRenderer.invoke(CHANNELS.shareSources) as Promise<ShareSource[]>,
  getShareStatus: () => ipcRenderer.invoke(CHANNELS.getShareStatus) as Promise<ShareStatus>,
  onShareStatus: (callback) => subscribe<ShareStatus>(CHANNELS.shareStatus, callback),
  pickAudio: () => ipcRenderer.invoke(CHANNELS.pickAudio) as Promise<MediaRef | null>,
  listAudioDevices: () => ipcRenderer.invoke(CHANNELS.audioDevices) as Promise<AudioDevice[]>,
  getFollowStatus: () => ipcRenderer.invoke(CHANNELS.getFollowStatus) as Promise<FollowStatus>,
  onFollowStatus: (callback) => subscribe<FollowStatus>(CHANNELS.followStatus, callback),
  reportFollowHeard: (text, final) => ipcRenderer.send(CHANNELS.followHeard, text, final),
  reportFollowState: (phase, message) => ipcRenderer.send(CHANNELS.followState, phase, message),
  getAudioStatus: () => ipcRenderer.invoke(CHANNELS.getAudioStatus) as Promise<AudioStatus>,
  onAudioStatus: (callback) => subscribe<AudioStatus>(CHANNELS.audioStatus, callback),
  reportAudioProgress: (positionMs, durationMs) => ipcRenderer.send(CHANNELS.audioProgress, positionMs, durationMs),
  onAudioProgress: (callback) => subscribe<AudioProgress>(CHANNELS.audioProgressOut, callback)
};

contextBridge.exposeInMainWorld('xp', api);

