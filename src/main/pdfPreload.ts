import { contextBridge, ipcRenderer } from 'electron';

/**
 * The only bridge the hidden PDF window gets: it receives one PDF file and sends back a picture of each page.
 * It cannot reach anything else in the app.
 */
contextBridge.exposeInMainWorld('xpPdf', {
  onJob: (callback: (data: Uint8Array) => void): void => {
    ipcRenderer.once('xp:pdf-job', (_event, data: Uint8Array) => callback(data));
  },
  page: (index: number, total: number, jpeg: Uint8Array): void => ipcRenderer.send('xp:pdf-page', index, total, jpeg),
  done: (error: string | null): void => ipcRenderer.send('xp:pdf-done', error)
});
