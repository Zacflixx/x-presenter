import { join } from 'node:path';
import { BrowserWindow, Menu, powerSaveBlocker, screen } from 'electron';
import type { Display } from 'electron';
import type { ProjectorStatus } from '../core/types';
import type { StoredScreen } from './persistence';

const MAX_AUTO_REOPENS_PER_MINUTE = 3;

export function toStored(display: Display): StoredScreen {
  const b = display.bounds;
  return { id: display.id, x: b.x, y: b.y, width: b.width, height: b.height };
}

/** Finds a saved screen again: by id first, then by identical position and size. */
export function findDisplay(target: StoredScreen): Display | null {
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

/** Stops a window from navigating away or opening new windows. */
export function lockDown(win: BrowserWindow): void {
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event) => event.preventDefault());
}

export interface OutputConfig {
  readonly htmlFile: string;
  readonly preload: string;
  readonly title: string;
  readonly icon?: string;
  readonly viewChannel: string;
  readonly getView: () => unknown;
  readonly getRemembered: () => StoredScreen | null;
  readonly remember: (screen: StoredScreen | null) => void;
  /** Called whenever the window opens, closes or moves, so the operator window can update. */
  readonly onChange: () => void;
}

/**
 * A full-screen window on a chosen display (the projector, or the stage display).
 * It never simply vanishes: if its screen is unplugged it drops into a normal window on the main
 * screen, and it goes back to full-screen when the screen returns. It reloads itself if its page
 * crashes, reopens if closed by accident, and keeps the display awake while open.
 */
export class OutputWindow {
  private win: BrowserWindow | null = null;
  private windowed = false;
  /** The operator took it out of full-screen on purpose (to reach the desktop). It stays put until told to go back. */
  private manual = false;
  private lastEscape = 0;
  /** Where the window should be. Kept while the screen is unplugged so it can come back. */
  private wanted: StoredScreen | null = null;
  private closingOnPurpose = false;
  private blocker: number | null = null;
  private readonly reopenTimes: number[] = [];

  constructor(private readonly cfg: OutputConfig) {}

  get isOpen(): boolean {
    return this.win !== null && !this.win.isDestroyed();
  }

  status(): ProjectorStatus {
    const remembered = this.wanted ?? this.cfg.getRemembered();
    return {
      open: this.isOpen,
      displayId: remembered ? (findDisplay(remembered)?.id ?? remembered.id) : null,
      waitingForScreen: this.isOpen && this.windowed,
      fullscreen: this.isOpen && !this.windowed && !this.manual
    };
  }

  /** Sends something else to the page (for example the share status). */
  send(channel: string, payload: unknown): void {
    if (this.win && !this.win.isDestroyed()) this.win.webContents.send(channel, payload);
  }

  /** True if this web page belongs to the window. */
  ownsWebContents(contents: Electron.WebContents | null): boolean {
    return contents !== null && this.win !== null && !this.win.isDestroyed() && this.win.webContents.id === contents.id;
  }

  push(): void {
    if (this.win && !this.win.isDestroyed()) this.win.webContents.send(this.cfg.viewChannel, this.cfg.getView());
  }

  /** Opens on `display`, or in a window on the main screen if `display` is null. */
  open(display: Display | null): void {
    this.destroyWindow();
    this.manual = false;
    if (display) {
      this.wanted = toStored(display);
      this.cfg.remember(this.wanted);
    }

    const win = new BrowserWindow({
      width: 960,
      height: 540,
      show: false,
      frame: true,
      resizable: true,
      fullscreenable: true,
      backgroundColor: '#000000',
      autoHideMenuBar: true,
      title: this.cfg.title,
      ...(this.cfg.icon ? { icon: this.cfg.icon } : {}),
      webPreferences: { preload: this.cfg.preload, contextIsolation: true, nodeIntegration: false, sandbox: false }
    });
    this.win = win;
    lockDown(win);
    win.setMenuBarVisibility(false);
    void win.loadFile(join(__dirname, '..', '..', 'renderer', this.cfg.htmlFile));

    win.once('ready-to-show', () => {
      this.place(win, display);
      win.show();
      this.push();
      this.cfg.onChange();
    });

    this.addExitControls(win);

    // If the page ever crashes or hangs, reload it at once rather than leaving the screen dead.
    win.webContents.on('render-process-gone', () => {
      if (!win.isDestroyed()) win.webContents.reload();
    });
    win.on('unresponsive', () => {
      if (!win.isDestroyed()) win.webContents.reload();
    });
    win.webContents.on('did-finish-load', () => this.push());

    win.on('closed', () => {
      if (this.win === win) this.win = null;
      this.stopBlocker();
      const deliberate = this.closingOnPurpose;
      this.closingOnPurpose = false;
      if (!deliberate) this.maybeReopen();
      this.cfg.onChange();
    });

    if (this.blocker === null) this.blocker = powerSaveBlocker.start('prevent-display-sleep');
  }

  /** Closes for good (the operator chose to). Forgets the screen it was waiting for. */
  close(): void {
    this.wanted = null;
    this.destroyWindow();
    this.cfg.onChange();
  }

  /**
   * Leaves full-screen (a normal window on the same screen, so the desktop can be reached) or goes back in.
   * Without this a full-screen projector on a single screen could not be got out of.
   */
  setFullscreen(on: boolean): void {
    const win = this.win;
    if (!win || win.isDestroyed()) return;
    if (on) {
      this.manual = false;
      this.place(win, this.wanted ? findDisplay(this.wanted) : null);
      return;
    }
    this.manual = true;
    const target = (this.wanted ? findDisplay(this.wanted) : null) ?? screen.getDisplayMatching(win.getBounds());
    const area = target.workArea;
    const width = Math.min(960, area.width);
    const height = Math.min(540, area.height);
    win.setAlwaysOnTop(false);
    win.setFullScreen(false);
    win.setBounds({ x: area.x + Math.round((area.width - width) / 2), y: area.y + Math.round((area.height - height) / 2), width, height });
    this.cfg.onChange();
  }

  toggleFullscreen(): void {
    this.setFullscreen(this.manual || this.windowed);
  }

  /** Right-click menu, F11, and pressing Escape twice: three ways out of full-screen, none of them by accident. */
  private addExitControls(win: BrowserWindow): void {
    win.webContents.on('context-menu', () => {
      if (win.isDestroyed()) return;
      const full = !this.manual && !this.windowed;
      Menu.buildFromTemplate([
        { label: full ? 'Exit full-screen' : 'Go full-screen on the chosen screen', click: () => this.toggleFullscreen() },
        { type: 'separator' },
        { label: `Close ${this.cfg.title.toLowerCase()}`, click: () => this.close() }
      ]).popup({ window: win });
    });
    win.webContents.on('before-input-event', (event, input) => {
      if (input.type !== 'keyDown') return;
      if (input.key === 'F11') {
        event.preventDefault();
        this.toggleFullscreen();
      } else if (input.key === 'Escape') {
        const now = Date.now();
        if (now - this.lastEscape < 1500 && !this.manual && !this.windowed) {
          event.preventDefault();
          this.setFullscreen(false);
        }
        this.lastEscape = now;
      }
    });
  }

  /** A screen was plugged in, unplugged or changed. Move the window, never drop it. */
  onDisplaysChanged(): void {
    const win = this.win;
    if (this.manual) return;
    if (win && !win.isDestroyed() && this.wanted) {
      const display = findDisplay(this.wanted);
      if (display) {
        if (this.windowed || !win.isFullScreen() || win.getBounds().x !== display.bounds.x) this.place(win, display);
      } else if (!this.windowed) {
        this.place(win, null);
      }
    }
  }

  private place(win: BrowserWindow, display: Display | null): void {
    if (win.isDestroyed()) return;
    if (display) {
      this.windowed = false;
      this.manual = false;
      win.setTitle(this.cfg.title);
      win.setAlwaysOnTop(true, 'screen-saver');
      win.setFullScreen(false);
      win.setBounds(display.bounds);
      win.setFullScreen(true);
    } else {
      this.windowed = true;
      win.setTitle(`${this.cfg.title} (chosen screen not found)`);
      win.setFullScreen(false);
      win.setAlwaysOnTop(false);
      const area = screen.getPrimaryDisplay().workArea;
      win.setBounds({ x: area.x + 80, y: area.y + 80, width: 960, height: 540 });
    }
    this.cfg.onChange();
  }

  private destroyWindow(): void {
    if (this.win && !this.win.isDestroyed()) {
      this.closingOnPurpose = true;
      this.win.close();
    }
    this.win = null;
    this.windowed = false;
    this.stopBlocker();
  }

  private stopBlocker(): void {
    if (this.blocker !== null && !this.isOpen) {
      powerSaveBlocker.stop(this.blocker);
      this.blocker = null;
    }
  }

  /** Closed by something other than the operator (for example Alt+F4). Bring it back. */
  private maybeReopen(): void {
    if (!this.wanted) return;
    const now = Date.now();
    while (this.reopenTimes.length > 0 && now - (this.reopenTimes[0] ?? 0) > 60000) this.reopenTimes.shift();
    if (this.reopenTimes.length >= MAX_AUTO_REOPENS_PER_MINUTE) return;
    this.reopenTimes.push(now);
    setTimeout(() => {
      if (!this.wanted || this.isOpen) return;
      this.open(findDisplay(this.wanted));
    }, 500);
  }
}

