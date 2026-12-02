import { randomBytes, randomUUID } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { networkInterfaces } from 'node:os';
import { app, BrowserWindow, dialog, ipcMain, powerSaveBlocker, screen, session } from 'electron';
import type { Display } from 'electron';
import { CHANNELS } from '../core/ipc';
import type { AppAction } from '../core/ipc';
import type { PresenterCommand } from '../core/presenter';
import { buildRemoteUrl, pickLanAddress } from '../core/remote';
import type { AppSnapshot, DisplayInfo, ProjectorStatus, RemoteInfo } from '../core/types';
import { AppModel } from './model';
import { FilePersistence } from './persistence';
import type { StoredProjector } from './persistence';
import { RemoteServer } from './remoteServer';

const RENDERER_DIR = join(__dirname, '..', '..', 'renderer');
const PRELOAD = join(__dirname, 'preload.js');
const MAX_IMPORT_BYTES = 1024 * 1024;
const MAX_AUTO_REOPENS_PER_MINUTE = 3;

let model: AppModel;
let remote: RemoteServer | null = null;
let operator: BrowserWindow | null = null;
let projector: BrowserWindow | null = null;
/** Where the projector should be. Kept while the screen is unplugged so it can come back. */
let wanted: StoredProjector | null = null;
let closingProjectorOnPurpose = false;
let blocker: number | null = null;
let notice: string | null = null;
let lastRemoteUrl: string | null = null;
const reopenTimes: number[] = [];

const newToken = (): string => randomBytes(12).toString('base64url');

// ---------- displays ----------

function displayInfo(d: Display, index: number): DisplayInfo {
  const primary = d.id === screen.getPrimaryDisplay().id;
  return {
    id: d.id,
    label: `Screen ${index + 1}${primary ? ' (main)' : ''}: ${d.bounds.width} x ${d.bounds.height}`,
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

/** Finds the saved screen again: by id first, then by identical position and size. */
function findDisplay(target: StoredProjector): Display | null {
  const all = screen.getAllDisplays();
  return (
    all.find((d) => d.id === target.id) ??
    all.find(
      (d) =>
        d.bounds.x === target.x &&
        d.bounds.y === target.y &&
        d.bounds.width === target.width &&
        d.bounds.height === target.height
    ) ??
    null
  );
}

// ---------- snapshot and pushing updates ----------

function remoteInfo(): RemoteInfo {
  if (!remote || remote.port === null) return { running: false, url: null };
  const address = pickLanAddress(networkInterfaces());
  if (!address) return { running: true, url: null };
  return { running: true, url: buildRemoteUrl(address, remote.port, model.getSettings().remoteToken) };
}

function projectorStatus(): ProjectorStatus {
  const open = projector !== null && !projector.isDestroyed();
  return {
    open,
    displayId: wanted ? (findDisplay(wanted)?.id ?? wanted.id) : null,
    waitingForScreen: !open && wanted !== null && findDisplay(wanted) === null
  };
}

function snapshot(): AppSnapshot {
  const parts = model.snapshot();
  const info = remoteInfo();
  lastRemoteUrl = info.url;
  return {
    songs: parts.songs,
    operator: parts.operator,
    displays: displayList(),
    projector: projectorStatus(),
    remote: info,
    notice
  };
}

function pushAll(): void {
  if (operator && !operator.isDestroyed()) operator.webContents.send(CHANNELS.snapshot, snapshot());
  pushProjector();
  remote?.broadcast();
}

function pushProjector(): void {
  if (projector && !projector.isDestroyed()) {
    projector.webContents.send(CHANNELS.projectorView, model.projectorView());
  }
}

// ---------- projector window ----------

function locked(win: BrowserWindow): void {
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event) => event.preventDefault());
}

function openProjector(display: Display): void {
  closeProjectorWindow();
  wanted = { id: display.id, x: display.bounds.x, y: display.bounds.y, width: display.bounds.width, height: display.bounds.height };
  model.setProjectorSetting(wanted);

  const win = new BrowserWindow({
    x: display.bounds.x,
    y: display.bounds.y,
    width: display.bounds.width,
    height: display.bounds.height,
    show: false,
    frame: false,
    resizable: false,
    fullscreenable: true,
    backgroundColor: '#000000',
    autoHideMenuBar: true,
    title: 'X-Presenter projector',
    webPreferences: { preload: PRELOAD, contextIsolation: true, nodeIntegration: false, sandbox: false }
  });
  projector = win;
  locked(win);
  win.setMenuBarVisibility(false);
  win.setAlwaysOnTop(true, 'screen-saver');
  void win.loadFile(join(RENDERER_DIR, 'projector.html'));

  win.once('ready-to-show', () => {
    win.setBounds(display.bounds);
    win.show();
    win.setFullScreen(true);
    pushProjector();
  });

  // If the page ever crashes or hangs, reload it at once rather than leaving the screen dead.
  win.webContents.on('render-process-gone', () => {
    if (!win.isDestroyed()) win.webContents.reload();
  });
  win.on('unresponsive', () => {
    if (!win.isDestroyed()) win.webContents.reload();
  });
  win.webContents.on('did-finish-load', pushProjector);

  win.on('closed', () => {
    if (projector === win) projector = null;
    stopBlocker();
    const deliberate = closingProjectorOnPurpose;
    closingProjectorOnPurpose = false;
    if (!deliberate) maybeReopen();
    pushAll();
  });

  if (blocker === null) blocker = powerSaveBlocker.start('prevent-display-sleep');
  pushAll();
}

function stopBlocker(): void {
  if (blocker !== null && projector === null) {
    powerSaveBlocker.stop(blocker);
    blocker = null;
  }
}

function closeProjectorWindow(): void {
  if (projector && !projector.isDestroyed()) {
    closingProjectorOnPurpose = true;
    projector.close();
  }
  projector = null;
  stopBlocker();
}

/** The projector was closed by something other than the operator (for example Alt+F4). Bring it back. */
function maybeReopen(): void {
  if (!wanted) return;
  const now = Date.now();
  while (reopenTimes.length > 0 && now - (reopenTimes[0] ?? 0) > 60000) reopenTimes.shift();
  if (reopenTimes.length >= MAX_AUTO_REOPENS_PER_MINUTE) return;
  reopenTimes.push(now);
  setTimeout(() => {
    const display = wanted ? findDisplay(wanted) : null;
    if (display && !projector) openProjector(display);
  }, 500);
}

function onDisplaysChanged(): void {
  if (projector && !projector.isDestroyed() && wanted) {
    const display = findDisplay(wanted);
    if (!display) {
      // The projector screen was unplugged. Close the window; it returns when the screen does.
      closeProjectorWindow();
    } else if (!projector.isFullScreen() || projector.getBounds().x !== display.bounds.x) {
      projector.setFullScreen(false);
      projector.setBounds(display.bounds);
      projector.setFullScreen(true);
    }
  } else if (!projector && wanted) {
    const display = findDisplay(wanted);
    if (display) openProjector(display);
  }
  pushAll();
}

// ---------- operator window ----------

function createOperator(): void {
  const win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1000,
    minHeight: 640,
    backgroundColor: '#101114',
    title: 'X-Presenter',
    autoHideMenuBar: true,
    webPreferences: { preload: PRELOAD, contextIsolation: true, nodeIntegration: false, sandbox: false }
  });
  operator = win;
  locked(win);
  void win.loadFile(join(RENDERER_DIR, 'index.html'));

  win.on('close', (event) => {
    if (projector && !projector.isDestroyed()) {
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
    wanted = null;
    closeProjectorWindow();
    app.quit();
  });
  win.webContents.on('render-process-gone', () => {
    if (!win.isDestroyed()) win.webContents.reload();
  });
}

// ---------- actions from the windows and the phone ----------

function handleAction(action: AppAction): void {
  notice = model.dispatch(action);
  pushAll();
}

async function importFiles(): Promise<number> {
  const options = {
    title: 'Import songs',
    properties: ['openFile', 'multiSelections'] as Array<'openFile' | 'multiSelections'>,
    filters: [
      { name: 'Song files', extensions: ['txt', 'cho', 'crd', 'chordpro', 'chopro', 'pro'] },
      { name: 'All files', extensions: ['*'] }
    ]
  };
  const result = operator ? await dialog.showOpenDialog(operator, options) : await dialog.showOpenDialog(options);
  if (result.canceled) return 0;

  let added = 0;
  const problems: string[] = [];
  for (const path of result.filePaths) {
    const name = basename(path, extname(path));
    try {
      if ((await stat(path)).size > MAX_IMPORT_BYTES) {
        problems.push(`${name} is too large`);
        continue;
      }
      const problem = model.importSource(await readFile(path, 'utf8'), name);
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

function registerIpc(): void {
  ipcMain.handle(CHANNELS.getSnapshot, () => snapshot());
  ipcMain.handle(CHANNELS.getProjectorView, () => model.projectorView());
  ipcMain.handle(CHANNELS.getSong, (_e, id: unknown) => (typeof id === 'string' ? model.getEditable(id) : null));
  ipcMain.handle(CHANNELS.importFiles, () => importFiles());
  ipcMain.on(CHANNELS.dispatch, (_e, action: AppAction) => {
    try {
      handleAction(action);
    } catch (error) {
      console.error('Action failed', error);
    }
  });
  ipcMain.on(CHANNELS.openProjector, (_e, displayId: unknown) => {
    const display = screen.getAllDisplays().find((d) => d.id === displayId);
    if (display) openProjector(display);
  });
  ipcMain.on(CHANNELS.closeProjector, () => {
    wanted = null;
    model.setProjectorSetting(null);
    closeProjectorWindow();
    pushAll();
  });
}

async function startRemote(): Promise<void> {
  const settings = model.getSettings();
  const server = new RemoteServer({
    token: settings.remoteToken,
    preferredPort: settings.remotePort,
    getView: () => model.operatorView(),
    onCommand: (command: PresenterCommand) => handleAction(command)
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

// ---------- start-up ----------

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (operator) {
      if (operator.isMinimized()) operator.restore();
      operator.focus();
    }
  });

  process.on('uncaughtException', (error) => console.error('Uncaught exception', error));
  process.on('unhandledRejection', (reason) => console.error('Unhandled rejection', reason));

  void app.whenReady().then(async () => {
    session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));

    model = new AppModel(new FilePersistence(join(app.getPath('userData'), 'library.json'), newToken), randomUUID, newToken, pushAll);
    registerIpc();
    await startRemote();
    createOperator();

    screen.on('display-added', onDisplaysChanged);
    screen.on('display-removed', onDisplaysChanged);
    screen.on('display-metrics-changed', onDisplaysChanged);

    // Wi-Fi often connects after launch, so keep the phone address fresh.
    setInterval(() => {
      if (remoteInfo().url !== lastRemoteUrl) pushAll();
    }, 5000).unref();
  });

  app.on('before-quit', () => {
    model?.flush();
    void remote?.stop();
  });
  app.on('window-all-closed', () => app.quit());
}
