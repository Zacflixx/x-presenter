// Draws the X-Presenter mark from SVG and writes build/icon.png and build/icon.ico.
// Run with Electron (it needs a real renderer to draw the SVG):  electron scripts/make-icon.js
// No libraries: the .ico file is assembled by hand from PNG images.
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const OUT = path.join(__dirname, '..', 'build');

// An original mark: a teal X on charcoal, with a small slide in the middle.
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">
  <rect x="6" y="6" width="244" height="244" rx="54" fill="#1C1C1E" stroke="#3A3A40" stroke-width="4"/>
  <path d="M76 68 L180 188" stroke="#2FD4B4" stroke-width="32" stroke-linecap="round" fill="none"/>
  <path d="M180 68 L76 188" stroke="#2FD4B4" stroke-width="32" stroke-linecap="round" fill="none" opacity="0.88"/>
  <rect x="98" y="108" width="60" height="40" rx="8" fill="#1C1C1E"/>
  <rect x="106" y="116" width="44" height="24" rx="4" fill="#2FD4B4"/>
</svg>`;

const SIZES = [16, 24, 32, 48, 64, 128, 256];

function buildIco(pngs) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(pngs.length, 4);
  const entries = [];
  let offset = 6 + pngs.length * 16;
  for (const { size, data } of pngs) {
    const e = Buffer.alloc(16);
    e[0] = size >= 256 ? 0 : size; // width (0 means 256)
    e[1] = size >= 256 ? 0 : size; // height
    e[2] = 0; // colours
    e[3] = 0;
    e.writeUInt16LE(1, 4); // planes
    e.writeUInt16LE(32, 6); // bits per pixel
    e.writeUInt32LE(data.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += data.length;
    entries.push(e);
  }
  return Buffer.concat([header, ...entries, ...pngs.map((p) => p.data)]);
}

app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const win = new BrowserWindow({
    show: false,
    width: 256,
    height: 256,
    useContentSize: true,
    transparent: true,
    frame: false,
    webPreferences: { offscreen: true }
  });
  const html = `<!doctype html><html><body style="margin:0;background:transparent;overflow:hidden">${SVG}</body></html>`;
  await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  await new Promise((r) => setTimeout(r, 500));
  const big = await win.webContents.capturePage({ x: 0, y: 0, width: 256, height: 256 });
  const pngs = SIZES.map((size) => ({
    size,
    data: (size === 256 ? big : big.resize({ width: size, height: size, quality: 'best' })).toPNG()
  }));
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'icon.png'), pngs[pngs.length - 1].data);
  fs.writeFileSync(path.join(OUT, 'icon.ico'), buildIco(pngs));
  fs.writeFileSync(path.join(OUT, 'icon.svg'), SVG);
  win.destroy();
  app.quit();
});
