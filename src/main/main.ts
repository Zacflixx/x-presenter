import { randomBytes, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { hostname, networkInterfaces } from 'node:os';
import { basename, extname, join } from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, net, protocol, safeStorage, screen, session, shell } from 'electron';
import { fetchXaltFeed } from './xaltFeed';
import { parseConnectUrl, songKey } from '../core/xalt';
import type { XaltSong } from '../core/xalt';
import type { Reply } from '../core/xaltApi';
import { NOT_CONNECTED } from '../core/xaltApi';
import { XaltApi } from './xaltApi';
import { XaltConnect } from './xaltConnect';
import { TokenStore } from './tokenStore';
import type { FeedResult } from '../core/xalt';
import type { Display } from 'electron';
import { CHANNELS } from '../core/ipc';
import type { AppAction, MediaTidy, MenuCommand, OutputName } from '../core/ipc';
import { convertSongFile } from '../core/importers';
import { AUDIO_EXTENSIONS, isMediaName, unusedMedia, VIDEO_EXTENSIONS } from '../core/media';
import type { MediaFileInfo } from '../core/media';
import { buildRemoteUrl, pickLanAddress, type RemoteCommand } from '../core/remote';
import { todayIso } from '../core/services';
import type { AppSnapshot, DisplayInfo, ImportedSlide, MediaRef, RemoteInfo } from '../core/types';
import { AudioHost } from './audioHost';
import { FollowHost } from './followHost';
import { biblePath, findPassage } from './bible';
import { installShareHandler, listShareSources, webContentsOfFrame } from './share';
import { importAudio, importImage, importImageBuffer, importVideo, MEDIA_EXTENSIONS } from './media';
import { MAX_PDF_BYTES, renderPdfPages } from './pdfHost';
import { readPptx } from './pptx';
import { slidesFromPptx } from './pptxImport';
import { buildMenu } from './menu';
import { AppModel } from './model';
import { lockDown, OutputWindow } from './outputWindow';
import { FilePersistence } from './persistence';
import { RemoteServer } from './remoteServer';

const PRELOAD = join(__dirname, 'preload.js');
/** The tiny bridge for the hidden PDF reader window. */
const PDF_PRELOAD = join(__dirname, 'pdfPreload.js');
const MAX_IMPORT_BYTES = 1024 * 1024;
const MEDIA_SCHEME = 'xp-media';
const MODEL_PATH = join(__dirname, '..', '..', '..', 'resources', 'vosk', 'model.tar.gz');
const ICON_PATH = join(__dirname, '..', '..', '..', 'build', 'icon.png');

// Pictures are served to the windows through our own address, so they can be shown without
// giving the pages access to the file system. This must be registered before the app is ready.
protocol.registerSchemesAsPrivileged([
  { scheme: MEDIA_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }
]);

// British English for built-in controls such as the date picker (day first).
app.commandLine.appendSwitch('lang', 'en-GB');

let model: AppModel;
let remote: RemoteServer | null = null;
let operator: BrowserWindow | null = null;
let projector: OutputWindow;
let audioHost: AudioHost;
let followHost: FollowHost;
let stage: OutputWindow;
let notice: string | null = null;
/** Sign in with Xalt. Created at start-up. */
let xaltConnect: XaltConnect | null = null;
/** Why the last capture request was refused, to put in the message the operator sees. */
let shareRefusal: string | null = null;
let lastRemoteUrl: string | null = null;
let mediaDir = '';

const newToken = (): string => randomBytes(12).toString('base64url');

// ---------- displays ----------

function displayInfo(d: Display, index: number): DisplayInfo {
  const primary = d.id === screen.getPrimaryDisplay().id;
  const name = d.label && d.label.trim() !== '' ? d.label.trim() : `Display ${index + 1}`;
  return {
    id: d.id,
    label: `Display ${index + 1}${primary ? ' (main)' : ''} · ${name} · ${d.bounds.width} x ${d.bounds.height}`,
    name,
    primary,
    x: d.bounds.x,
    y: d.bounds.y,
    width: d.bounds.width,
    height: d.bounds.height
  };
}

function displayList(): DisplayInfo[] {
  return screen.getAllDisplays().map(displayInfo);
}

// ---------- snapshot and pushing updates ----------

function remoteInfo(): RemoteInfo {
  if (!remote || remote.port === null) return { running: false, url: null, displayUrl: null, stageUrl: null };
  const address = pickLanAddress(networkInterfaces());
  if (!address) return { running: true, url: null, displayUrl: null, stageUrl: null };
  const token = model.getSettings().remoteToken;
  return {
    running: true,
    url: buildRemoteUrl(address, remote.port, token),
    displayUrl: buildRemoteUrl(address, remote.port, token, '/display'),
    stageUrl: buildRemoteUrl(address, remote.port, token, '/stagedisplay')
  };
}

function snapshot(): AppSnapshot {
  const parts = model.snapshot();
  const info = remoteInfo();
  lastRemoteUrl = info.url;
  return {
    xaltConnect: xaltConnect?.status() ?? NOT_CONNECTED,
    follow: parts.follow,
    audio: parts.audio,
    stageCue: parts.stageCue,
    activePropId: parts.activePropId,
    share: parts.share,
    timers: parts.timers,
    activeMessageId: parts.activeMessageId,
    canUndo: parts.canUndo,
    canRedo: parts.canRedo,
    serviceTitle: parts.serviceTitle,
    currentServiceId: parts.currentServiceId,
    services: parts.services,
    songs: parts.songs,
    operator: parts.operator,
    settings: parts.settings,
    displays: displayList(),
    projector: projector.status(),
    stage: stage.status(),
    remote: info,
    notice
  };
}

let menuKey = '';

/** Rebuilds the menu bar when something it shows has changed (screens, undo and redo, open windows). */
function updateMenu(snap: AppSnapshot): void {
  const key = JSON.stringify([snap.displays.map((d) => d.id), snap.projector.open, snap.stage.open, snap.canUndo, snap.canRedo, snap.settings.showChords, snap.settings.licenceTools]);
  if (key === menuKey) return;
  menuKey = key;
  Menu.setApplicationMenu(
    buildMenu({
      displays: snap.displays,
      projectorOpen: snap.projector.open,
      stageOpen: snap.stage.open,
      canUndo: snap.canUndo,
      canRedo: snap.canRedo,
      showChords: snap.settings.showChords,
      licenceTools: snap.settings.licenceTools,
      operator: () => operator,
      send: sendMenu,
      act: handleAction,
      openOutput: (name, id) => {
        const display = screen.getAllDisplays().find((d) => d.id === id);
        if (display) outputOf(name).open(display);
      },
      closeOutput: (name) => outputOf(name).close()
    })
  );
}

function sendMenu(command: MenuCommand): void {
  if (operator && !operator.isDestroyed()) {
    if (operator.isMinimized()) operator.restore();
    operator.focus();
    operator.webContents.send(CHANNELS.menu, command);
  }
}

function pushAll(): void {
  if (operator && !operator.isDestroyed()) {
    const snap = snapshot();
    operator.webContents.send(CHANNELS.snapshot, snap);
    operator.setTitle(`${snap.serviceTitle} \u2014 X-Presenter`);
    updateMenu(snap);
  }
  projector?.push();
  projector?.send(CHANNELS.shareStatus, model.shareStatus());
  audioHost?.push();
  followHost?.sync(model.followStatus().on);
  stage?.push();
  remote?.broadcast();
}

// ---------- operator window ----------

function createOperator(): void {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1180,
    minHeight: 720,
    backgroundColor: '#161618',
    title: 'X-Presenter',
    icon: nativeImage.createFromPath(ICON_PATH),
    autoHideMenuBar: false,
    webPreferences: { preload: PRELOAD, contextIsolation: true, nodeIntegration: false, sandbox: false }
  });
  operator = win;
  lockDown(win);
  void win.loadFile(join(__dirname, '..', '..', 'renderer', 'index.html'));

  win.on('close', (event) => {
    if (projector.isOpen) {
      const choice = dialog.showMessageBoxSync(win, {
        type: 'warning',
        buttons: ['Keep running', 'Close and blank the projector'],
        defaultId: 0,
        cancelId: 0,
        title: 'Close X-Presenter?',
        message: 'The projector is open.',
        detail: 'Closing now will turn the projector screen off.'
      });
      if (choice === 0) event.preventDefault();
    }
  });
  win.on('closed', () => {
    operator = null;
    projector.close();
    stage.close();
    app.quit();
  });
  win.webContents.on('render-process-gone', () => {
    if (!win.isDestroyed()) win.webContents.reload();
  });
}

// ---------- actions from the windows and the phone ----------

function handleAction(action: AppAction): void {
  // If a share could not start, say which check refused it.
  if (action.type === 'share/ended' && shareRefusal !== null) {
    action = { ...action, reason: `The screen or window could not be shared: ${shareRefusal}. The slides are back.` };
  }
  if (action.type === 'share/ended' || action.type === 'share/start') shareRefusal = null;
  notice = model.dispatch(action);
  pushAll();
}

function pickerOptions(title: string, properties: Array<'openFile' | 'multiSelections'>, filters: Electron.FileFilter[]): Electron.OpenDialogOptions {
  return { title, properties, filters };
}

async function chooseFiles(options: Electron.OpenDialogOptions): Promise<string[]> {
  const result = operator ? await dialog.showOpenDialog(operator, options) : await dialog.showOpenDialog(options);
  return result.canceled ? [] : result.filePaths;
}

async function importFiles(): Promise<number> {
  const paths = await chooseFiles(
    pickerOptions('Import songs', ['openFile', 'multiSelections'], [
      { name: 'Song files', extensions: ['txt', 'cho', 'crd', 'chordpro', 'chopro', 'pro', 'xml', 'show'] },
      { name: 'All files', extensions: ['*'] }
    ])
  );
  if (paths.length === 0) return 0;

  let added = 0;
  const problems: string[] = [];
  for (const path of paths) {
    const name = basename(path, extname(path));
    try {
      if ((await stat(path)).size > MAX_IMPORT_BYTES) {
        problems.push(`${name} is too large`);
        continue;
      }
      const converted = convertSongFile(basename(path), await readFile(path, 'utf8'));
      if (!converted) {
        problems.push(`${name} is not a song file X-Presenter understands`);
        continue;
      }
      const problem = model.importSource(converted.source, converted.title || name);
      if (problem) problems.push(`${name}: no lyrics found`);
      else added++;
    } catch {
      problems.push(`${name} could not be read`);
    }
  }
  notice = problems.length > 0 ? `Not imported: ${problems.join('; ')}.` : null;
  pushAll();
  return added;
}

const MAX_PPTX_BYTES = 100 * 1024 * 1024;
const MAX_PICTURE_SLIDES = 100;

/**
 * Adds a PowerPoint file (also Google Slides, Keynote or Canva exported as .pptx) or a set of pictures (Canva or
 * anything else exported as PNG or JPG) to the service as one item of slides. The message says what happened.
 */
async function importSlides(): Promise<void> {
  const paths = await chooseFiles(
    pickerOptions('Import slides', ['openFile', 'multiSelections'], [{ name: 'PowerPoint (.pptx), PDF or pictures', extensions: ['pptx', 'pdf', ...MEDIA_EXTENSIONS] }])
  );
  if (paths.length === 0) return;
  const pptx = paths.find((p) => extname(p).toLowerCase() === '.pptx');
  const pdf = pptx ? undefined : paths.find((p) => extname(p).toLowerCase() === '.pdf');
  try {
    if (pdf) {
      if ((await stat(pdf)).size > MAX_PDF_BYTES) throw new Error('That PDF is too large (over 60 MB).');
      const drawn = await renderPdfPages(await readFile(pdf), PDF_PRELOAD);
      const slides: ImportedSlide[] = [];
      for (const page of drawn.pages) {
        const file = importImageBuffer(page, mediaDir);
        if (file) slides.push({ lines: [], image: file, fill: true });
      }
      if (slides.length === 0) throw new Error('No pages could be read from that PDF.');
      const title = basename(pdf, extname(pdf)).slice(0, 120) || 'PDF';
      const problem = model.dispatch({ type: 'item/add', draft: { kind: 'slides', title, slides }, background: null });
      if (problem) throw new Error(problem);
      const notes = [
        drawn.total > drawn.pages.length ? `only the first ${drawn.pages.length} of ${drawn.total} pages were added` : null,
        paths.length > 1 ? 'only the PDF was used' : null
      ].filter((n): n is string => n !== null);
      notice = `Added "${title}": ${slides.length} ${slides.length === 1 ? 'page' : 'pages'} as full-screen slides.${notes.length > 0 ? ` ${notes.join('; ')}.` : ''}`;
    } else if (pptx) {
      if ((await stat(pptx)).size > MAX_PPTX_BYTES) throw new Error('That file is too large (over 100 MB).');
      const read = readPptx(await readFile(pptx));
      if (!read.ok) throw new Error(read.message);
      const made = slidesFromPptx(read.deck, (data) => importImageBuffer(data, mediaDir));
      if (made.slides.length === 0) throw new Error('There was nothing to show in that file: no words or usable pictures.');
      const title = basename(pptx, extname(pptx)).slice(0, 120) || 'Slides';
      const problem = model.dispatch({ type: 'item/add', draft: { kind: 'slides', title, slides: made.slides }, background: null });
      if (problem) throw new Error(problem);
      const notes = [
        made.empty > 0 ? `${made.empty} empty ${made.empty === 1 ? 'slide was' : 'slides were'} left out` : null,
        made.pictureProblems > 0 ? `${made.pictureProblems} ${made.pictureProblems === 1 ? 'picture' : 'pictures'} could not be used` : null,
        paths.length > 1 ? 'only the PowerPoint file was used' : null
      ].filter((n): n is string => n !== null);
      notice = `Added "${title}": ${made.slides.length} ${made.slides.length === 1 ? 'slide' : 'slides'}.${notes.length > 0 ? ` ${notes.join('; ')}.` : ''}`;
    } else {
      const names = [...paths].sort((a, b) => basename(a).localeCompare(basename(b), 'en', { numeric: true })).slice(0, MAX_PICTURE_SLIDES);
      const slides: ImportedSlide[] = [];
      let skipped = 0;
      for (const path of names) {
        try {
          slides.push({ lines: [], image: importImage(path, mediaDir).file, fill: true });
        } catch {
          skipped++;
        }
      }
      if (slides.length === 0) throw new Error('None of those pictures could be used.');
      const title = slides.length === 1 ? basename(names[0] ?? '', extname(names[0] ?? '')).slice(0, 120) || 'Picture' : `Pictures (${slides.length})`;
      const problem = model.dispatch({ type: 'item/add', draft: { kind: 'slides', title, slides }, background: null });
      if (problem) throw new Error(problem);
      notice = `Added "${title}": ${slides.length} full-screen ${slides.length === 1 ? 'picture' : 'pictures'}.${skipped > 0 ? ` ${skipped} could not be used.` : ''}${paths.length > MAX_PICTURE_SLIDES ? ` Only the first ${MAX_PICTURE_SLIDES} were added.` : ''}`;
    }
  } catch (error) {
    notice = error instanceof Error ? error.message : 'Those slides could not be imported.';
  }
  pushAll();
}

async function pickImage(): Promise<MediaRef | null> {
  const paths = await chooseFiles(
    pickerOptions('Choose a picture', ['openFile'], [{ name: 'Pictures', extensions: MEDIA_EXTENSIONS }])
  );
  const path = paths[0];
  if (!path) return null;
  try {
    const ref = importImage(path, mediaDir);
    model.addMedia(ref);
    return ref;
  } catch (error) {
    notice = error instanceof Error ? error.message : 'That picture could not be used.';
    pushAll();
    return null;
  }
}

async function pickAudio(): Promise<MediaRef | null> {
  const paths = await chooseFiles(
    pickerOptions('Choose a track', ['openFile'], [{ name: 'Audio (MP3, WAV, OGG, M4A, FLAC)', extensions: [...AUDIO_EXTENSIONS] }])
  );
  const path = paths[0];
  if (!path) return null;
  try {
    const ref = await importAudio(path, mediaDir);
    model.addMedia(ref);
    return ref;
  } catch (error) {
    notice = error instanceof Error ? error.message : 'That track could not be used.';
    pushAll();
    return null;
  }
}

/** Finds the media files nothing uses, and (when asked) moves them to the Recycle Bin so a mistake can be undone. */
async function tidyMedia(remove: boolean): Promise<MediaTidy> {
  let files: MediaFileInfo[];
  try {
    const names = (await readdir(mediaDir)).filter(isMediaName);
    const found = await Promise.all(
      names.map(async (name) => {
        try {
          const s = await stat(join(mediaDir, name));
          return s.isFile() ? { name, bytes: s.size, modifiedMs: s.mtimeMs } : null;
        } catch {
          return null;
        }
      })
    );
    files = found.filter((f): f is MediaFileInfo => f !== null);
  } catch {
    return { count: 0, bytes: 0, failed: 0 };
  }
  const unused = unusedMedia(files, model.mediaReferences(), Date.now());
  if (!remove) return { count: unused.length, bytes: unused.reduce((n, f) => n + f.bytes, 0), failed: 0 };
  // Check again just before moving, in case something started using a file in the meantime.
  const still = new Set(unusedMedia(unused, model.mediaReferences(), Date.now()).map((f) => f.name));
  let count = 0;
  let bytes = 0;
  let failed = 0;
  for (const f of unused) {
    if (!still.has(f.name)) continue;
    try {
      await shell.trashItem(join(mediaDir, f.name));
      count += 1;
      bytes += f.bytes;
    } catch {
      failed += 1;
    }
  }
  return { count, bytes, failed };
}

async function pickVideo(): Promise<MediaRef | null> {
  const paths = await chooseFiles(
    pickerOptions('Choose a looping video', ['openFile'], [{ name: 'Videos (MP4 or WebM)', extensions: [...VIDEO_EXTENSIONS] }])
  );
  const path = paths[0];
  if (!path) return null;
  try {
    const ref = await importVideo(path, mediaDir);
    model.addMedia(ref);
    return ref;
  } catch (error) {
    notice = error instanceof Error ? error.message : 'That video could not be used.';
    pushAll();
    return null;
  }
}

function outputOf(name: OutputName): OutputWindow {
  return name === 'projector' ? projector : stage;
}

function registerIpc(): void {
  ipcMain.handle(CHANNELS.getSnapshot, () => snapshot());
  ipcMain.handle(CHANNELS.getProjectorView, () => model.projectorView());
  ipcMain.handle(CHANNELS.getStageView, () => model.stageView());
  ipcMain.handle(CHANNELS.getSong, (_e, id: unknown) => (typeof id === 'string' ? model.getEditable(id) : null));
  ipcMain.handle(CHANNELS.getItem, (_e, id: unknown) => (typeof id === 'string' ? model.getItem(id) : null));
  ipcMain.handle(CHANNELS.importFiles, () => importFiles());
  ipcMain.handle(CHANNELS.pickImage, () => pickImage());
  ipcMain.handle(CHANNELS.importSlides, () => importSlides());
  ipcMain.handle(CHANNELS.pickVideo, () => pickVideo());
  ipcMain.handle(CHANNELS.tidyMedia, (_e, remove: unknown) => tidyMedia(remove === true));
  ipcMain.handle(CHANNELS.pickAudio, () => pickAudio());
  ipcMain.handle(CHANNELS.audioDevices, () => audioHost.devices());
  ipcMain.handle(CHANNELS.getAudioStatus, () => model.audioStatus());
  ipcMain.handle(CHANNELS.getFollowStatus, () => model.followStatus());
  // What the listening window hears. Only that window may say so, and a slide change is pushed out only when one happens.
  ipcMain.on(CHANNELS.followHeard, (e, text: unknown, final: unknown) => {
    if (!followHost.owns(e.sender) || typeof text !== 'string' || typeof final !== 'boolean') return;
    if (model.hear(text, final)) pushAll();
  });
  ipcMain.on(CHANNELS.followState, (e, phase: unknown, message: unknown) => {
    if (!followHost.owns(e.sender)) return;
    if (phase === 'loading' || phase === 'listening' || phase === 'error') model.setFollowPhase(phase, typeof message === 'string' ? message : null);
  });
  // The hidden player says how far through the track it is; pass it on to the operator window.
  ipcMain.on(CHANNELS.audioProgress, (_e, positionMs: unknown, durationMs: unknown) => {
    if (typeof positionMs === 'number' && typeof durationMs === 'number' && operator && !operator.isDestroyed()) {
      operator.webContents.send(CHANNELS.audioProgressOut, { positionMs, durationMs });
    }
  });
  ipcMain.handle(CHANNELS.shareSources, async () => {
    try {
      const open = projector.status();
      return await listShareSources({ projectorDisplayId: open.open ? open.displayId : null, ownTitles: ['X-Presenter'] });
    } catch (error) {
      console.error('Could not list screens and windows', error);
      return [];
    }
  });
  ipcMain.handle(CHANNELS.getShareStatus, () => model.shareStatus());
  ipcMain.handle(CHANNELS.fetchXalt, (): Promise<FeedResult> | FeedResult => {
    const link = model.xaltLink();
    if (link === null) return { ok: false, message: 'Paste the link from Xalt first.' };
    return fetchXaltFeed(link, (url, init) => net.fetch(url, init));
  });
  registerXaltIpc();
  ipcMain.handle(CHANNELS.getLicenceReport, (_e, from: unknown, to: unknown) => model.licenceReport(from, to));
  ipcMain.handle(CHANNELS.saveTextFile, async (_e, name: unknown, text: unknown): Promise<boolean> => {
    if (typeof name !== 'string' || typeof text !== 'string' || text.length > 2_000_000) return false;
    const safe = name.replace(/[^A-Za-z0-9 ._-]/g, '').slice(0, 80) || 'report.csv';
    const options = { defaultPath: join(app.getPath('documents'), safe), filters: [{ name: 'Spreadsheet (CSV)', extensions: ['csv'] }] };
    const picked = operator && !operator.isDestroyed() ? await dialog.showSaveDialog(operator, options) : await dialog.showSaveDialog(options);
    if (picked.canceled || !picked.filePath) return false;
    try {
      await writeFile(picked.filePath, '﻿' + text, 'utf8');
      return true;
    } catch (error) {
      console.error('Could not save the report', error);
      notice = 'The report could not be saved there. Try another folder.';
      pushAll();
      return false;
    }
  });
  ipcMain.handle(CHANNELS.bibleLookup, (_e, reference: unknown, translation: unknown) =>
    typeof reference === 'string' && reference.length <= 100 ? findPassage(reference, biblePath(translation)) : { ok: false, error: 'Type a reference, for example John 3:16.' }
  );
  ipcMain.on(CHANNELS.dispatch, (_e, action: AppAction) => {
    try {
      handleAction(action);
    } catch (error) {
      console.error('Action failed', error);
    }
  });
  ipcMain.on(CHANNELS.openOutput, (_e, name: unknown, displayId: unknown) => {
    if (name !== 'projector' && name !== 'stage') return;
    const display = screen.getAllDisplays().find((d) => d.id === displayId);
    if (display) outputOf(name).open(display);
  });
  ipcMain.on(CHANNELS.setOutputFullscreen, (_e, name: unknown, on: unknown) => {
    if ((name === 'projector' || name === 'stage') && typeof on === 'boolean') outputOf(name).setFullscreen(on);
  });
  ipcMain.on(CHANNELS.closeOutput, (_e, name: unknown) => {
    if (name === 'projector' || name === 'stage') outputOf(name).close();
  });
}

const CONTENT_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  mp4: 'video/mp4',
  webm: 'video/webm'
};

/**
 * Serves files from the media folder. Videos need "Range" support (the player asks for pieces of the
 * file so it can loop and seek), so the file is streamed in the pieces that were asked for.
 */
function registerMedia(): void {
  protocol.handle(MEDIA_SCHEME, async (request) => {
    const url = new URL(request.url);
    const name = decodeURIComponent(url.pathname.slice(1));
    // The one built-in file the pages may read: the speech model for Follow along.
    const isModel = url.hostname === 'asset' && name === 'vosk-model.tar.gz';
    if (!isModel && !isMediaName(name)) return new Response('Not found', { status: 404 });
    const path = isModel ? MODEL_PATH : join(mediaDir, name);
    try {
      const size = (await stat(path)).size;
      const type = isModel ? 'application/gzip' : (CONTENT_TYPES[extname(name).slice(1)] ?? 'application/octet-stream');
      const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? '');
      let start = 0;
      let end = size - 1;
      let status = 200;
      if (range && size > 0) {
        const first = range[1] ?? '';
        const last = range[2] ?? '';
        if (first === '' && last !== '') {
          start = Math.max(0, size - Number(last)); // the last N bytes
        } else {
          start = first === '' ? 0 : Number(first);
          end = last === '' ? size - 1 : Math.min(Number(last), size - 1);
        }
        if (start > end || start >= size) {
          return new Response('Range not satisfiable', { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
        }
        status = 206;
      }
      const headers: Record<string, string> = {
        'Content-Type': type,
        'Accept-Ranges': 'bytes',
        'Content-Length': String(size === 0 ? 0 : end - start + 1)
      };
      if (status === 206) headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
      const body = size === 0 ? null : (Readable.toWeb(createReadStream(path, { start, end })) as ReadableStream);
      return new Response(body, { status, headers });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  });
}
async function startRemote(): Promise<void> {
  const settings = model.getSettings();
  const server = new RemoteServer({
    token: settings.remoteToken,
    preferredPort: settings.remotePort,
    getView: () => model.remoteView(),
    onCommand: (command: RemoteCommand) => handleAction(command),
    display: {
      rendererDir: join(__dirname, '..', '..', 'renderer'),
      mediaDir: () => mediaDir,
      getProjectorView: () => model.projectorView(),
      getStageView: () => model.stageView(),
      getShareStatus: () => model.shareStatus()
    }
  });
  try {
    await server.start();
    remote = server;
  } catch (error) {
    // The phone remote is optional. Everything else keeps working without it.
    console.error('Phone remote could not start', error);
    notice = 'The phone remote could not start. Everything else still works.';
  }
}

function makeOutputs(): void {
  projector = new OutputWindow({
    htmlFile: 'projector.html',
    preload: PRELOAD,
    title: 'X-Presenter projector',
    icon: ICON_PATH,
    viewChannel: CHANNELS.projectorView,
    getView: () => model.projectorView(),
    getRemembered: () => model.getSettings().projector,
    remember: (s) => model.setScreenSetting('projector', s),
    onChange: pushAll
  });
  stage = new OutputWindow({
    htmlFile: 'stage.html',
    preload: PRELOAD,
    title: 'X-Presenter stage display',
    icon: ICON_PATH,
    viewChannel: CHANNELS.stageView,
    getView: () => model.stageView(),
    getRemembered: () => model.getSettings().stage,
    remember: (s) => model.setScreenSetting('stage', s),
    onChange: pushAll
  });
}

// ---------- Sign in with Xalt ----------

function registerXaltIpc(): void {
  const none = (): Reply<never> => ({ ok: false, message: 'Sign in with Xalt first.' });
  ipcMain.handle(CHANNELS.xaltConnectStart, async () => {
    await xaltConnect?.startPairing();
  });
  ipcMain.handle(CHANNELS.xaltConnectCancel, () => xaltConnect?.cancel());
  ipcMain.handle(CHANNELS.xaltSignOut, () => xaltConnect?.signOut());
  ipcMain.handle(CHANNELS.xaltServices, async (): Promise<Reply<unknown>> => {
    if (!xaltConnect) return none();
    const api = xaltApi;
    const result = await xaltConnect.withKey((token) => api.services(token));
    return result.ok ? { ok: true, value: result.value } : { ok: false, message: result.message };
  });
  ipcMain.handle(CHANNELS.xaltSongs, async (): Promise<Reply<unknown>> => {
    if (!xaltConnect) return none();
    const api = xaltApi;
    const result = await xaltConnect.withKey((token) => api.songs(token));
    return result.ok ? { ok: true, value: result.value } : { ok: false, message: result.message };
  });
  ipcMain.handle(CHANNELS.xaltImportService, async (_e, id: unknown): Promise<Reply<string>> => {
    if (!xaltConnect || typeof id !== 'string') return none();
    const api = xaltApi;
    const result = await xaltConnect.withKey((token) => api.service(token, id));
    if (!result.ok) return { ok: false, message: result.message };
    const problem = model.dispatch({ type: 'xalt/import', service: result.value });
    pushAll();
    return problem === null ? { ok: true, value: `Built "${result.value.title}" from Xalt.` } : { ok: false, message: problem };
  });
  ipcMain.handle(CHANNELS.xaltAddSongs, async (_e, items: unknown, toService: unknown): Promise<Reply<string>> => {
    if (!xaltConnect || !Array.isArray(items) || items.length === 0 || items.length > 50) return none();
    const api = xaltApi;
    const wanted = items.flatMap((i: unknown) => {
      const r = typeof i === 'object' && i !== null ? (i as Record<string, unknown>) : {};
      return typeof r['id'] === 'string' ? [{ id: r['id'], key: typeof r['key'] === 'string' ? r['key'] : null }] : [];
    });
    const songs: XaltSong[] = [];
    let missed = 0;
    for (const w of wanted) {
      const result = await xaltConnect.withKey((token) => api.song(token, w.id, w.key));
      if (result.ok) songs.push(result.value);
      else if (result.kind === 'unauthorized') return { ok: false, message: result.message };
      else missed++;
    }
    if (songs.length === 0) return { ok: false, message: missed > 0 ? 'Xalt could not give those songs. Try again in a moment.' : 'Nothing to add.' };
    const have = new Set(model.snapshot().songs.map((s) => songKey(s.title)));
    const already = songs.filter((s) => have.has(songKey(s.title))).length;
    const problem = model.dispatch({ type: 'xalt/songs', songs, toService: toService === true });
    pushAll();
    if (problem !== null) return { ok: false, message: problem };
    const fresh = songs.length - already;
    const parts = [`${fresh} added to the library`];
    if (already > 0) parts.push(`${already} already in the library, kept as they are`);
    if (toService === true) parts.push('all put in this service');
    if (missed > 0) parts.push(`${missed} could not be fetched`);
    return { ok: true, value: `${parts.join(', ')}.` };
  });
}

let xaltApi: XaltApi = new XaltApi((url, init) => net.fetch(url, init));

// ---------- one-click connect from Xalt (xpresenter://xalt?link=...) ----------

const PROTOCOL = 'xpresenter';
let connecting = false;

function showOperator(): void {
  if (!operator || operator.isDestroyed()) return;
  if (operator.isMinimized()) operator.restore();
  operator.show();
  operator.focus();
}

function hostOf(link: string | null): string | null {
  try {
    return link ? new URL(link).hostname : null;
  } catch {
    return null;
  }
}

/**
 * Xalt's "Open in X-Presenter" button. The address is checked strictly, the person is asked before a new or
 * changed link is saved (a web page must never be able to point the app at another site on its own),
 * then the setlist is fetched and, if Xalt named a service, that service is built.
 */
async function connectFromXalt(raw: string): Promise<void> {
  showOperator();
  if (connecting) return;
  connecting = true;
  try {
    const current = model.xaltLink();
    const parsed = parseConnectUrl(raw, [hostOf(current)].filter((h): h is string => h !== null));
    if (!parsed.ok) {
      notice = parsed.message;
      pushAll();
      return;
    }
    if (parsed.link !== current) {
      const options = {
        type: 'question' as const,
        buttons: ['Connect and fetch', 'Cancel'],
        defaultId: 1,
        cancelId: 1,
        title: 'Connect Xalt?',
        message: 'Connect Xalt and fetch?',
        detail:
          `Xalt (${parsed.host}) wants to save a private setlist link in X-Presenter${current ? ', replacing the one you have' : ''}, and fetch your upcoming services.

Only continue if you have just pressed a button in Xalt to open X-Presenter.`
      };
      const answer = operator && !operator.isDestroyed() ? await dialog.showMessageBox(operator, options) : await dialog.showMessageBox(options);
      if (answer.response !== 0) {
        notice = 'Xalt was not connected.';
        pushAll();
        return;
      }
      notice = model.dispatch({ type: 'xalt/link', link: parsed.link });
      if (notice !== null) {
        pushAll();
        return;
      }
    }
    const link = model.xaltLink();
    if (link === null) return;
    const result = await fetchXaltFeed(link, (url, init) => net.fetch(url, init));
    if (!result.ok) {
      notice = result.message;
      pushAll();
      return;
    }
    const service = parsed.serviceId === null ? null : (result.feed.services.find((s) => s.id === parsed.serviceId) ?? null);
    if (service) {
      notice = model.dispatch({ type: 'xalt/import', service });
      pushAll();
    } else {
      // No service named, or it is not in the list: show the list as the Xalt window does.
      notice = parsed.serviceId === null ? null : 'That service is not in your Xalt list. Choose one below.';
      pushAll();
      sendMenu('import-xalt');
    }
  } finally {
    connecting = false;
  }
}

function connectArgument(argv: readonly string[]): string | null {
  return argv.find((a) => a.toLowerCase().startsWith(`${PROTOCOL}://`)) ?? null;
}

// ---------- start-up ----------

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  // Only an installed copy registers itself for xpresenter:// links, so a development run never takes the link from the real app.
  if (app.isPackaged) app.setAsDefaultProtocolClient(PROTOCOL);
  // A second launch (for example from a Xalt link) brings this window forward instead of opening another copy.
  app.on('second-instance', (_event, argv) => {
    showOperator();
    const link = connectArgument(argv);
    if (link) void connectFromXalt(link).catch((error: unknown) => console.error('Xalt connect failed', error));
  });
  app.on('open-url', (event, url) => {
    event.preventDefault();
    if (model) void connectFromXalt(url).catch((error: unknown) => console.error('Xalt connect failed', error));
  });

  process.on('uncaughtException', (error) => console.error('Uncaught exception', error));
  process.on('unhandledRejection', (reason) => console.error('Unhandled rejection', reason));

  void app.whenReady().then(async () => {
    // Nothing may use the camera, microphone or screen, except the projector page capturing the screen the operator chose.
    // In this version of Electron, sharing a screen or window asks for "media" (not "display-capture"), so the projector
    // page needs "media" too. It only ever gets the one screen or window the operator chose, handed over by the
    // display-media handler, and nothing in the projector page asks for the camera or microphone.
    session.defaultSession.setPermissionRequestHandler((wc, permission, callback) =>
      callback((((permission as string) === 'display-capture' || permission === 'media') && projector.ownsWebContents(wc)) || (permission === 'media' && followHost.owns(wc)))
    );
    // Naming the speakers needs the media permission check to pass. That only reveals device names; asking for the
    // microphone or camera is still refused above, and nothing in the app ever asks.
    session.defaultSession.setPermissionCheckHandler(
      (wc, permission) =>
        ((permission as string) === 'display-capture' && projector.ownsWebContents(wc)) ||
        (permission === 'media' && (audioHost.owns(wc) || followHost.owns(wc) || (wc !== null && BrowserWindow.fromWebContents(wc) !== null)))
    );
    mediaDir = join(app.getPath('userData'), 'media');
    registerMedia();

    const deps = { newToken, newId: randomUUID, today: () => todayIso(new Date()) };
    model = new AppModel(
      new FilePersistence(join(app.getPath('userData'), 'library.json'), deps),
      { newId: randomUUID, newToken, now: () => new Date() },
      pushAll
    );
    makeOutputs();
    followHost = new FollowHost(PRELOAD, () => model.followStatus(), CHANNELS.followStatus);
    audioHost = new AudioHost(PRELOAD, () => model.audioStatus(), CHANNELS.audioStatus);
    installShareHandler(session.defaultSession, {
      getShare: () => model.shareStatus().share,
      isProjectorFrame: (frame) => projector.ownsWebContents(webContentsOfFrame(frame)),
      onRefused: (reason) => {
        shareRefusal = reason;
      }
    });
    xaltApi = new XaltApi((url, init) => net.fetch(url, init));
    xaltConnect = new XaltConnect({
      api: xaltApi,
      store: new TokenStore(join(app.getPath('userData'), 'xalt-connection.json'), {
        available: () => safeStorage.isEncryptionAvailable(),
        encrypt: (text) => safeStorage.encryptString(text),
        decrypt: (data) => safeStorage.decryptString(data)
      }),
      // Only ever called with a checked Xalt address.
      openExternal: (url) => void shell.openExternal(url).catch(() => undefined),
      deviceName: () => `X-Presenter on ${hostname().replace(/[^\p{L}\p{N} ._-]/gu, '').slice(0, 40) || 'this computer'}`,
      now: () => Date.now(),
      scheduler: { setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>) },
      onChange: pushAll
    });
    registerIpc();
    await startRemote();
    createOperator();
    audioHost.start();
    const launchLink = connectArgument(process.argv);
    if (launchLink) void connectFromXalt(launchLink).catch((error: unknown) => console.error('Xalt connect failed', error));

    const displaysChanged = (): void => {
      projector.onDisplaysChanged();
      stage.onDisplaysChanged();
      pushAll();
    };
    screen.on('display-added', displaysChanged);
    screen.on('display-removed', displaysChanged);
    screen.on('display-metrics-changed', displaysChanged);

    // Wi-Fi often connects after launch, so keep the phone address fresh.
    setInterval(() => {
      if (remoteInfo().url !== lastRemoteUrl) pushAll();
    }, 5000).unref();

    // Once a second: stop countdowns that ran out, and redraw the screens while one is running.
    setInterval(() => {
      if (model.tick()) pushAll();
    }, 1000).unref();
  });

  app.on('before-quit', () => {
    xaltConnect?.dispose();
    followHost?.destroy();
    model?.flush();
    void remote?.stop();
  });
  app.on('window-all-closed', () => app.quit());
}

