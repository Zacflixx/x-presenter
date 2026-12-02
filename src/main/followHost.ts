import { join } from 'node:path';
import { BrowserWindow } from 'electron';
import type { FollowStatus } from '../core/types';
import { lockDown } from './outputWindow';

/**
 * A hidden window that listens to the microphone for Follow along. It exists only while Follow along is on,
 * so the microphone is never open at any other time. It is the only page allowed to ask for the microphone.
 */
export class FollowHost {
  private win: BrowserWindow | null = null;

  constructor(
    private readonly preload: string,
    private readonly getStatus: () => FollowStatus,
    private readonly channel: string
  ) {}

  /** Opens or closes the listening window to match whether Follow along is on. */
  sync(on: boolean): void {
    if (on && !this.win) this.start();
    else if (!on && this.win) this.destroy();
    else this.push();
  }

  private start(): void {
    const win = new BrowserWindow({
      show: false,
      width: 320,
      height: 200,
      webPreferences: { preload: this.preload, contextIsolation: true, nodeIntegration: false, sandbox: false, backgroundThrottling: false }
    });
    this.win = win;
    lockDown(win);
    void win.loadFile(join(__dirname, '..', '..', 'renderer', 'follow.html'));
    win.webContents.on('did-finish-load', () => this.push());
  }

  push(): void {
    if (this.win && !this.win.isDestroyed()) this.win.webContents.send(this.channel, this.getStatus());
  }

  owns(contents: Electron.WebContents | null): boolean {
    return contents !== null && this.win !== null && !this.win.isDestroyed() && this.win.webContents.id === contents.id;
  }

  destroy(): void {
    if (this.win && !this.win.isDestroyed()) this.win.destroy();
    this.win = null;
  }
}
