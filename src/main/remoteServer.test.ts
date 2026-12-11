import { afterEach, describe, expect, it } from 'vitest';
import type { RemoteCommand, RemoteView } from '../core/remote';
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

let server: RemoteServer | null = null;
// A fresh port per test, so fetch never reuses a connection that the previous test closed.
let nextPort = 18100;

async function start(received: RemoteCommand[]): Promise<string> {
  nextPort += 20;
  server = new RemoteServer({
    token: 'secret-token-123',
    preferredPort: nextPort,
    getView: () => view,
    onCommand: (c) => received.push(c)
  });
  const port = await server.start('127.0.0.1');
  return `http://127.0.0.1:${port}`;
}

afterEach(async () => {
  await server?.stop();
  server = null;
});

describe('RemoteServer', () => {
  it('serves the page and state only with the right token', async () => {
    const base = await start([]);
    expect((await fetch(`${base}/?k=wrong`)).status).toBe(403);
    expect((await fetch(`${base}/`)).status).toBe(403);
    const page = await fetch(`${base}/?k=secret-token-123`);
    expect(page.status).toBe(200);
    expect(await page.text()).toContain('X-Presenter remote');
    const state = await fetch(`${base}/api/state?k=secret-token-123`);
    expect(await state.json()).toEqual(view);
  });

  it('accepts valid commands and rejects bad ones', async () => {
    const received: RemoteCommand[] = [];
    const base = await start(received);
    const post = (body: string): Promise<Response> =>
      fetch(`${base}/api/command?k=secret-token-123`, { method: 'POST', body });
    expect((await post('{"type":"next"}')).status).toBe(200);
    expect((await post('{"type":"jump","itemIndex":0,"sectionIndex":1}')).status).toBe(200);
    expect((await post('{"type":"prop/show","id":"p1"}')).status).toBe(200);
    expect((await post('{"type":"explode"}')).status).toBe(400);
    expect((await post('not json')).status).toBe(400);
    expect(received).toEqual([{ type: 'next' }, { type: 'jump', itemIndex: 0, sectionIndex: 1 }, { type: 'prop/show', id: 'p1' }]);
    const noToken = await fetch(`${base}/api/command`, { method: 'POST', body: '{"type":"next"}' });
    expect(noToken.status).toBe(403);
    expect(received).toHaveLength(3);
  });

  it('streams updates to connected phones', async () => {
    const base = await start([]);
    const controller = new AbortController();
    const res = await fetch(`${base}/api/events?k=secret-token-123`, { signal: controller.signal });
    const reader = res.body?.getReader();
    if (!reader) throw new Error('no stream');
    const first = new TextDecoder().decode((await reader.read()).value);
    expect(first.startsWith('data: ')).toBe(true);
    server?.broadcast();
    const second = new TextDecoder().decode((await reader.read()).value);
    expect(second).toContain('"mode":"live"');
    controller.abort();
  });

  it('moves to the next port if the first is taken', async () => {
    const received: RemoteCommand[] = [];
    const base = await start(received);
    const taken = Number(base.split(':')[2]);
    const other = new RemoteServer({ token: 't', preferredPort: taken, getView: () => view, onCommand: () => undefined });
    const port = await other.start('127.0.0.1');
    expect(base.endsWith(String(port))).toBe(false);
    await other.stop();
  });
});
