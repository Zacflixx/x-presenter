const { app, BrowserWindow, ipcMain, screen } = require('electron');
const path = require('path');
const song = require('./song');

let operator = null;
let projector = null;
let state = { index: 0, blank: false };

function displayList() {
  const primary = screen.getPrimaryDisplay().id;
  return screen.getAllDisplays().map((d, i) => ({
    id: d.id,
    label: `Screen ${i + 1}${d.id === primary ? ' (primary)' : ''} - ${d.bounds.width}x${d.bounds.height}`,
    primary: d.id === primary
  }));
}

function slidePayload() {
  const s = song.sections[state.index];
  return { blank: state.blank, label: s.label, lines: s.lines, title: song.title };
}

function sendState() {
  const payload = {
    index: state.index,
    total: song.sections.length,
    blank: state.blank,
    current: song.sections[state.index],
    next: song.sections[state.index + 1] || null,
    projectorOpen: !!projector
  };
  if (operator && !operator.isDestroyed()) operator.webContents.send('state', payload);
  if (projector && !projector.isDestroyed()) projector.webContents.send('slide', slidePayload());
}

function sendDisplays() {
  if (operator && !operator.isDestroyed()) operator.webContents.send('displays', displayList());
}

function openProjector(displayId) {
  closeProjector();
  const target = screen.getAllDisplays().find((d) => d.id === displayId);
  if (!target) return;
  projector = new BrowserWindow({
    x: target.bounds.x,
    y: target.bounds.y,
    width: target.bounds.width,
    height: target.bounds.height,
    frame: false,
    backgroundColor: '#000000',
    autoHideMenuBar: true,
    alwaysOnTop: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js') }
  });
  projector.setMenuBarVisibility(false);
  projector.loadFile(path.join(__dirname, 'projector.html'));
  projector.once('ready-to-show', () => {
    projector.setBounds(target.bounds);
    projector.setFullScreen(true);
    sendState();
  });
  projector.on('closed', () => {
    projector = null;
    sendState();
  });
}

function closeProjector() {
  if (projector && !projector.isDestroyed()) projector.close();
  projector = null;
}

function createOperator() {
  operator = new BrowserWindow({
    width: 1000,
    height: 700,
    title: 'X-Presenter prototype - operator',
    webPreferences: { preload: path.join(__dirname, 'preload.js') }
  });
  operator.loadFile(path.join(__dirname, 'operator.html'));
  operator.webContents.on('did-finish-load', () => {
    sendDisplays();
    sendState();
  });
  operator.on('closed', () => {
    operator = null;
    closeProjector();
    app.quit();
  });
}

app.whenReady().then(() => {
  createOperator();
  screen.on('display-added', sendDisplays);
  screen.on('display-removed', sendDisplays);
  screen.on('display-metrics-changed', sendDisplays);

  ipcMain.on('next', () => { state.index = Math.min(state.index + 1, song.sections.length - 1); state.blank = false; sendState(); });
  ipcMain.on('prev', () => { state.index = Math.max(state.index - 1, 0); state.blank = false; sendState(); });
  ipcMain.on('blank', () => { state.blank = !state.blank; sendState(); });
  ipcMain.on('open-projector', (_e, id) => openProjector(id));
  ipcMain.on('close-projector', () => { closeProjector(); sendState(); });
  ipcMain.on('projector-ready', () => sendState());
});

app.on('window-all-closed', () => app.quit());
