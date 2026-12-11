import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RemoteView } from '../core/remote';
import type { SlideView } from '../core/types';
import { RemoteServer } from './remoteServer';

const view: RemoteView = {
  mode: 'live',
  screen: { kind: 'blank' },
  current: null,
  next: null,
  upcoming: [],
  song: null,
  preService: [],
  outline: [],
  remote: { share: null, props: [], activePropId: null, audio: null }
};

const TOKEN = 'secret-token-123';
let server: RemoteServer | null = null;
let dir = '';
let nextPort = 18700;
let slide: SlideView = { kind: 'blank' };

async function start(): Promise<string> {
  nextPort += 20;
  server = new RemoteServer({
    token: TOKEN,
    preferredPort: nextPort,
    getView: () => view,
    onCommand: () => undefined,
    display: {
      rendererDir: join(dir, 'renderer'),
      mediaDir: () => join(dir, 'media'),
      getProjectorView: () => slide,
      getStageView: () => ({
        clock: { startedAt: null, elapsedMs: 0, plannedMin: 70 },
        mode: 'live',
        songTitle: null,
        sectionLabel: null,
        lines: [],
        chords: null,
        nextLabel: null,
        nextLines: [],
        nextChords: null
      }),
      getShareStatus: () => ({ share: null, showing: false, outputDevice: null })
    }
  });
  const port = await server.start('127.0.0.1');
  return `http://127.0.0.1:${port}`;
}

beforeEach(async () => {
  slide = { kind: 'blank' };
  dir = await mkdtemp(join(tmpdir(), 'xp-display-'));
  await mkdir(join(dir, 'renderer', 'assets'), { recursive: true });
  await mkdir(join(dir, 'media'), { recursive: true });
  await writeFile(join(dir, 'renderer', 'projector.html'), '<!doctype html><html><head><title>P</title></head><body>projector</body></html>');
  await writeFile(join(dir, 'renderer', 'stage.html'), '<!doctype html><html><head><title>S</title></head><body>stage</body></html>');
  await writeFile(join(dir, 'renderer', 'assets', 'app-abc123.js'), 'console.log(1)');
  await writeFile(join(dir, 'media', 'pic-1.png'), Buffer.from('0123456789'));
  await writeFile(join(dir, 'media', 'song-1.mp3'), Buffer.from('audio'));
  await writeFile(join(dir, 'secret.txt'), 'private');
});

afterEach(async () => {
  await server?.stop();
  server = null;
  await rm(dir, { recursive: true, force: true });
});

describe('web display', () => {
  it('serves the projector and stage pages only with the token, with the shim added', async () => {
    const base = await start();
    expect((await fetch(`${base}/display`)).status).toBe(403);
    expect((await fetch(`${base}/display?k=wrong`)).status).toBe(403);
    const page = await (await fetch(`${base}/display?k=${TOKEN}`)).text();
    expect(page).toContain('projector');
    expect(page).toContain(`/xp-shim.js?k=${TOKEN}`);
    expect(await (await fetch(`${base}/stagedisplay?k=${TOKEN}`)).text()).toContain('stage');
    const shim = await fetch(`${base}/xp-shim.js?k=${TOKEN}`);
    expect(await shim.text()).toContain('EventSource');
  });

  it('serves built assets without a token, but nothing else from the folder', async () => {
    const base = await start();
    const asset = await fetch(`${base}/assets/app-abc123.js`);
    expect(asset.status).toBe(200);
    expect(asset.headers.get('content-type')).toContain('javascript');
    // Not a plain file name, so it falls through to the token check and is refused.
    expect((await fetch(`${base}/assets/..%2Fsecret.txt`)).status).toBe(403);
    expect((await fetch(`${base}/assets/missing.js`)).status).toBe(404);
    expect((await fetch(`${base}/assets/notes.txt`)).status).toBe(404);
  });

  it('serves pictures with ranges, and only valid picture or video names', async () => {
    const base = await start();
    expect((await fetch(`${base}/media/pic-1.png`)).status).toBe(403);
    const all = await fetch(`${base}/media/pic-1.png?k=${TOKEN}`);
    expect(all.status).toBe(200);
    expect(all.headers.get('content-type')).toBe('image/png');
    const part = await fetch(`${base}/media/pic-1.png?k=${TOKEN}`, { headers: { Range: 'bytes=2-4' } });
    expect(part.status).toBe(206);
    expect(await part.text()).toBe('234');
    expect(part.headers.get('content-range')).toBe('bytes 2-4/10');
    expect((await fetch(`${base}/media/pic-1.png?k=${TOKEN}`, { headers: { Range: 'bytes=50-' } })).status).toBe(416);
    // Music is not part of the web display, and path tricks are refused.
    expect((await fetch(`${base}/media/song-1.mp3?k=${TOKEN}`)).status).toBe(404);
    expect((await fetch(`${base}/media/..%2Fsecret.txt?k=${TOKEN}`)).status).toBe(404);
    expect((await fetch(`${base}/media/%ZZ?k=${TOKEN}`)).status).toBe(404);
  });

  it('streams the projector view to the display, and again when it changes', async () => {
    const base = await start();
    expect((await fetch(`${base}/api/display-events`)).status).toBe(403);
    const controller = new AbortController();
    const res = await fetch(`${base}/api/display-events?k=${TOKEN}`, { signal: controller.signal });
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    const reader = res.body?.getReader();
    const decoder = new TextDecoder();
    const next = async (): Promise<{ projector: SlideView }> => {
      const chunk = await reader?.read();
      return JSON.parse(decoder.decode(chunk?.value).replace(/^data: /, '')) as { projector: SlideView };
    };
    expect((await next()).projector).toEqual({ kind: 'blank' });
    slide = { kind: 'clear', style: { background: 'x' } as never, message: null, prop: null };
    server?.broadcast();
    expect((await next()).projector.kind).toBe('clear');
    controller.abort();
  });

  it('does not offer the display when it is not set up', async () => {
    nextPort += 20;
    server = new RemoteServer({ token: TOKEN, preferredPort: nextPort, getView: () => view, onCommand: () => undefined });
    const port = await server.start('127.0.0.1');
    expect((await fetch(`http://127.0.0.1:${port}/display?k=${TOKEN}`)).status).toBe(404);
  });
});
