import { join } from 'node:path';
import { BrowserWindow } from 'electron';
import type { AudioDevice, AudioStatus } from '../core/types';
import { lockDown } from './outputWindow';

/**
 * A hidden window that plays the background track. It is always there (whether or not the projector is open),
 * is never throttled when hidden, and comes back by itself if its page crashes.
 */
export class AudioHost {
  private win: BrowserWindow | null = null;

  constructor(
    private readonly preload: string,
    private readonly getStatus: () => AudioStatus,
    private readonly channel: string
  ) {}

  start(): void {
    const win = new BrowserWindow({
      show: false,
      width: 320,
      height: 200,
      webPreferences: { preload: this.preload, contextIsolation: true, nodeIntegration: false, sandbox: false, backgroundThrottling: false }
    });
    this.win = win;
    lockDown(win);
    void win.loadFile(join(__dirname, '..', '..', 'renderer', 'audio.html'));
    win.webContents.on('render-process-gone', () => {
      if (!win.isDestroyed()) win.webContents.reload();
    });
    win.webContents.on('did-finish-load', () => this.push());
  }

  /** Sends the current status to the player. */
  push(): void {
    if (this.win && !this.win.isDestroyed()) this.win.webContents.send(this.channel, this.getStatus());
  }

  owns(contents: Electron.WebContents | null): boolean {
    return contents !== null && this.win !== null && !this.win.isDestroyed() && this.win.webContents.id === contents.id;
  }

  /** The speakers and headphones, with their names. */
  async devices(): Promise<AudioDevice[]> {
    if (!this.win || this.win.isDestroyed()) return [];
    try {
      const list = (await this.win.webContents.executeJavaScript(
        `navigator.mediaDevices.enumerateDevices().then((l) => l.filter((d) => d.kind === 'audiooutput').map((d) => ({ id: d.deviceId, label: d.label })))`
      )) as AudioDevice[];
      return list.filter((d) => d.id !== '').slice(0, 30);
    } catch (error) {
      console.error('Could not list audio devices', error);
      return [];
    }
  }

  destroy(): void {
    if (this.win && !this.win.isDestroyed()) this.win.destroy();
    this.win = null;
  }
}