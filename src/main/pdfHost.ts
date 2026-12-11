import { join } from 'node:path';
import { BrowserWindow, ipcMain } from 'electron';
import type { IpcMainEvent } from 'electron';
import { lockDown } from './outputWindow';

export const MAX_PDF_BYTES = 60 * 1024 * 1024;
export const MAX_PDF_PAGES = 100;
const TIMEOUT_MS = 180000;

export interface PdfPages {
  /** A JPEG of each page, in order. */
  readonly pages: Buffer[];
  /** How many pages the PDF has (more than `pages` when it was longer than the limit). */
  readonly total: number;
}

/**
 * Draws each page of a PDF as a picture. The PDF is opened by pdf.js in a hidden, sandboxed window that can do
 * nothing but this, so a damaged or hostile PDF never reaches the rest of the app. The window is closed afterwards.
 */
export function renderPdfPages(data: Buffer, preload: string): Promise<PdfPages> {
  return new Promise((resolve, reject) => {
    if (data.length > MAX_PDF_BYTES) {
      reject(new Error('That PDF is too large (over 60 MB).'));
      return;
    }
    const win = new BrowserWindow({
      show: false,
      width: 400,
      height: 300,
      webPreferences: { preload, contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false }
    });
    lockDown(win);
    const pages: Buffer[] = [];
    let total = 0;
    let finished = false;

    const finish = (error: Error | null): void => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      ipcMain.removeListener('xp:pdf-page', onPage);
      ipcMain.removeListener('xp:pdf-done', onDone);
      if (!win.isDestroyed()) win.destroy();
      if (error) reject(error);
      else resolve({ pages, total });
    };
    const mine = (event: IpcMainEvent): boolean => !win.isDestroyed() && event.sender.id === win.webContents.id;
    const onPage = (event: IpcMainEvent, index: unknown, count: unknown, jpeg: unknown): void => {
      if (!mine(event)) return;
      if (typeof index !== 'number' || typeof count !== 'number' || !(jpeg instanceof Uint8Array)) return;
      if (index !== pages.length || pages.length >= MAX_PDF_PAGES || jpeg.length > 25 * 1024 * 1024) return;
      total = Math.max(0, Math.round(count));
      pages.push(Buffer.from(jpeg));
    };
    const onDone = (event: IpcMainEvent, error: unknown): void => {
      if (!mine(event)) return;
      if (typeof error === 'string' && error !== '') finish(new Error(error.slice(0, 200)));
      else finish(null);
    };
    const timer = setTimeout(() => finish(new Error('The PDF took too long to read.')), TIMEOUT_MS);
    ipcMain.on('xp:pdf-page', onPage);
    ipcMain.on('xp:pdf-done', onDone);
    win.webContents.on('render-process-gone', () => finish(new Error('The PDF could not be read.')));
    win.webContents.once('did-finish-load', () => {
      if (!win.isDestroyed()) win.webContents.send('xp:pdf-job', new Uint8Array(data));
    });
    // Straight after another PDF the page can fail to load while the last reader is still closing, so try once more.
    const page = join(__dirname, '..', '..', 'renderer', 'pdf.html');
    const load = (attempt: number): void => {
      win.loadFile(page).catch(() => {
        if (finished || win.isDestroyed()) return;
        if (attempt === 0) setTimeout(() => load(1), 400);
        else finish(new Error('The PDF reader could not start. Try again.'));
      });
    };
    load(0);
  });
}
