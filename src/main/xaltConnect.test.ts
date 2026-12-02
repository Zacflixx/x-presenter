import { createServer } from 'node:http';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TokenStore } from './tokenStore';
import type { SecretBox } from './tokenStore';
import { XaltApi } from './xaltApi';
import { XaltConnect } from './xaltConnect';
import type { Scheduler } from './xaltConnect';

const SECRET = 'ab'.repeat(32);
const TOKEN = 'cd'.repeat(32);
const VERIFY = 'https://xaltteams.com/app/connect?code=ABCD-EFGH';

/** An invented Xalt: the same routes and answers as docs/xalt-api.md, with a few switches. */
class FakeXalt {
  claims: string[] = ['pending', 'pending', 'approved'];
  keyAccepted = true;
  down = false;
  redirect = false;
  expiresAt = '2026-12-06T10:10:00Z';
  seenAuth: (string | undefined)[] = [];
  seenBodies: string[] = [];
  server: Server | null = null;
  base = '';

  async listen(): Promise<void> {
    this.server = createServer((req, res) => this.handle(req, res));
    await new Promise<void>((resolve) => this.server?.listen(0, '127.0.0.1', resolve));
    const address = this.server.address();
    this.base = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;
  }

  close(): Promise<void> {
    return new Promise((resolve) => {
      this.server?.close(() => resolve());
      this.server?.closeAllConnections();
    });
  }

  private json(res: ServerResponse, status: number, body: unknown): void {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
  }

  private handle(req: IncomingMessage, res: ServerResponse): void {
    let body = '';
    req.on('data', (c: Buffer) => (body += c.toString('utf8')));
    req.on('end', () => {
      this.seenBodies.push(body);
      this.seenAuth.push(req.headers.authorization);
      const path = (req.url ?? '').split('?')[0];
      if (this.redirect) {
        res.writeHead(302, { Location: 'https://evil.example/steal' });
        res.end();
      } else if (this.down) {
        this.json(res, 503, { error: 'unavailable' });
      } else if (path === '/api/presenter/connect/start' && req.method === 'POST') {
        this.json(res, 200, { version: 1, code: 'ABCD-EFGH', secret: SECRET, expiresAt: this.expiresAt, verifyUrl: VERIFY });
      } else if (path === '/api/presenter/connect/claim' && req.method === 'POST') {
        const status = this.claims.shift() ?? 'pending';
        this.json(res, 200, status === 'approved' ? { status, token: TOKEN } : { status });
      } else if (path.startsWith('/api/presenter/v1/')) {
        if (!this.keyAccepted || req.headers.authorization !== `Bearer ${TOKEN}`) this.json(res, 401, { error: 'unauthorized' });
        else if (path === '/api/presenter/v1/services') this.json(res, 200, { services: [{ id: 's1', title: 'Sunday Service', date: '2026-12-06', teamName: 'Team A', songCount: 2 }] });
        else if (path === '/api/presenter/v1/songs/a1') this.json(res, 200, { song: { id: 'a1', title: 'Morning Light', writer: 'A. Writer', ccli: '1', defaultKey: 'G', chart: 'Verse 1\nLine' } });
        else this.json(res, 404, { error: 'not_found' });
      } else {
        this.json(res, 404, { error: 'not_found' });
      }
    });
  }
}

/** A clock the test winds on, so polling never waits for real time. */
class FakeClock implements Scheduler {
  now = Date.parse('2026-12-06T10:00:00Z');
  private next: (() => void) | null = null;
  setTimeout(fn: () => void): unknown {
    this.next = fn;
    return 1;
  }
  clearTimeout(): void {
    this.next = null;
  }
  get waiting(): boolean {
    return this.next !== null;
  }
  async tick(ms = 2500): Promise<void> {
    this.now += ms;
    const fn = this.next;
    this.next = null;
    fn?.();
    // Let the call to the invented server finish.
    await new Promise((r) => setTimeout(r, 60));
  }
}

const box: SecretBox = {
  available: () => true,
  encrypt: (t) => Buffer.from(`enc:${t.split('').reverse().join('')}`, 'utf8'),
  decrypt: (b) => b.toString('utf8').slice(4).split('').reverse().join('')
};

let xalt: FakeXalt;
let dir = '';
let opened: string[] = [];
let clock: FakeClock;
let changes = 0;

function make(): XaltConnect {
  return new XaltConnect({
    api: new XaltApi((url, init) => fetch(url, init), xalt.base),
    store: new TokenStore(join(dir, 'key.json'), box),
    openExternal: (u) => opened.push(u),
    deviceName: () => 'X-Presenter on TEST',
    now: () => clock.now,
    scheduler: clock,
    onChange: () => changes++
  });
}

beforeEach(async () => {
  xalt = new FakeXalt();
  await xalt.listen();
  dir = mkdtempSync(join(tmpdir(), 'xp-conn-'));
  opened = [];
  clock = new FakeClock();
  changes = 0;
});

afterEach(async () => {
  await xalt.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('Sign in with Xalt', () => {
  it('shows the code, opens the Xalt page, polls, and keeps the key once allowed', async () => {
    const c = make();
    expect(c.status().connected).toBe(false);
    await c.startPairing();
    expect(c.status()).toMatchObject({ phase: 'waiting', code: 'ABCD-EFGH', connected: false });
    expect(opened).toEqual([VERIFY]);
    expect(JSON.parse(xalt.seenBodies[0] ?? '{}')).toEqual({ deviceName: 'X-Presenter on TEST' });

    await clock.tick(); // pending
    expect(c.status().phase).toBe('waiting');
    await clock.tick(); // pending
    await clock.tick(); // approved
    expect(c.status()).toMatchObject({ connected: true, phase: 'idle', code: null, deviceName: 'X-Presenter on TEST' });
    expect(clock.waiting).toBe(false);

    // Kept on disk, encrypted, and found again by a new run.
    const file = readFileSync(join(dir, 'key.json'), 'utf8');
    expect(file).not.toContain(TOKEN);
    expect(make().status()).toMatchObject({ connected: true, deviceName: 'X-Presenter on TEST' });
  });

  it('says so when the code runs out, by time or by Xalt', async () => {
    xalt.expiresAt = '2026-12-06T10:00:05Z';
    const c = make();
    await c.startPairing();
    await clock.tick(2500);
    await clock.tick(4000); // past expiresAt
    expect(c.status()).toMatchObject({ phase: 'error', connected: false });
    expect(c.status().message).toMatch(/ran out/);
    expect(clock.waiting).toBe(false);

    xalt.expiresAt = '2026-12-06T11:00:00Z';
    xalt.claims = ['expired'];
    await c.startPairing();
    await clock.tick();
    expect(c.status().message).toMatch(/ran out/);
  });

  it('handles an unknown sign-in and stops polling', async () => {
    xalt.claims = ['unknown'];
    const c = make();
    await c.startPairing();
    await clock.tick();
    expect(c.status()).toMatchObject({ phase: 'error' });
    expect(c.status().message).toMatch(/did not recognise/);
    expect(clock.waiting).toBe(false);
  });

  it('cancels, and an old poll cannot connect afterwards', async () => {
    const c = make();
    await c.startPairing();
    c.cancel();
    expect(c.status()).toMatchObject({ phase: 'idle', code: null, connected: false });
    await clock.tick();
    await clock.tick();
    expect(c.status().connected).toBe(false);
  });

  it('keeps trying through a short outage, then gives up', async () => {
    const c = make();
    await c.startPairing();
    xalt.down = true;
    for (let i = 0; i < 5; i++) await clock.tick();
    expect(c.status().phase).toBe('waiting');
    await clock.tick();
    expect(c.status()).toMatchObject({ phase: 'error' });
    expect(c.status().message).toMatch(/not available/);
  });

  it('reports a failed start plainly', async () => {
    xalt.down = true;
    const c = make();
    await c.startPairing();
    expect(c.status()).toMatchObject({ phase: 'error' });
    expect(c.status().message).toMatch(/not available/);
    expect(opened).toEqual([]);
  });

  it('never follows a redirect, so the key and secret cannot be handed on', async () => {
    xalt.redirect = true;
    const c = make();
    await c.startPairing();
    expect(c.status().phase).toBe('error');
    expect(opened).toEqual([]);
  });
});

describe('using the key', () => {
  async function signedIn(): Promise<XaltConnect> {
    const c = make();
    xalt.claims = ['approved'];
    await c.startPairing();
    await clock.tick();
    expect(c.status().connected).toBe(true);
    return c;
  }
  const api = (): XaltApi => new XaltApi((url, init) => fetch(url, init), xalt.base);

  it('sends the key as a bearer token and reads services and a song', async () => {
    const c = await signedIn();
    const a = api();
    const services = await c.withKey((t) => a.services(t));
    expect(services).toMatchObject({ ok: true });
    expect(xalt.seenAuth.at(-1)).toBe(`Bearer ${TOKEN}`);
    const song = await c.withKey((t) => a.song(t, 'a1', 'A'));
    expect(song).toMatchObject({ ok: true, value: { title: 'Morning Light', key: 'G' } });
    expect(await c.withKey((t) => a.song(t, 'nope', null))).toMatchObject({ ok: false, kind: 'not_found' });
    expect(await c.withKey((t) => a.song(t, '../x', null))).toMatchObject({ ok: false, kind: 'not_found' });
    expect(c.status().connected).toBe(true);
  });

  it('forgets the key at once on a 401 and asks to sign in again', async () => {
    const c = await signedIn();
    xalt.keyAccepted = false;
    const result = await c.withKey((t) => api().services(t));
    expect(result).toMatchObject({ ok: false, kind: 'unauthorized' });
    expect(c.status()).toMatchObject({ connected: false, phase: 'error' });
    expect(c.status().message).toMatch(/Sign in with Xalt again/);
    expect(make().status().connected).toBe(false); // gone from the disk too
    expect(await c.withKey((t) => api().services(t))).toMatchObject({ ok: false, kind: 'unauthorized' });
  });

  it('a 503 or an outage does not sign you out', async () => {
    const c = await signedIn();
    xalt.down = true;
    expect(await c.withKey((t) => api().services(t))).toMatchObject({ ok: false, kind: 'unavailable' });
    await xalt.close();
    expect(await c.withKey((t) => api().services(t))).toMatchObject({ ok: false, kind: 'offline' });
    expect(c.status().connected).toBe(true);
    await xalt.listen();
  });

  it('signs out by forgetting the key', async () => {
    const c = await signedIn();
    c.signOut();
    expect(c.status().connected).toBe(false);
    expect(make().status().connected).toBe(false);
    expect(await c.withKey((t) => api().services(t))).toMatchObject({ ok: false, kind: 'unauthorized' });
  });
});

describe('TokenStore', () => {
  it('round-trips, refuses damage, and falls back to plain text only when the system cannot encrypt', () => {
    const path = join(dir, 'k.json');
    const safe = new TokenStore(path, box);
    expect(safe.save({ token: TOKEN, deviceName: 'PC' })).toBe(true);
    expect(safe.load()).toEqual({ token: TOKEN, deviceName: 'PC' });
    expect(readFileSync(path, 'utf8')).toContain('"mode":"safe"');
    expect(safe.save({ token: 'not a key', deviceName: 'PC' })).toBe(false);

    writeFileSync(path, '{ broken');
    expect(safe.load()).toBeNull();
    writeFileSync(path, JSON.stringify({ v: 1, mode: 'plain', deviceName: 'PC', data: Buffer.from('short').toString('base64') }));
    expect(safe.load()).toBeNull();

    const plain = new TokenStore(path, { ...box, available: () => false });
    expect(plain.save({ token: TOKEN, deviceName: 'PC' })).toBe(true);
    expect(readFileSync(path, 'utf8')).toContain('"mode":"plain"');
    expect(plain.load()?.token).toBe(TOKEN);
    // A file made with encryption cannot be read when encryption is no longer available.
    safe.save({ token: TOKEN, deviceName: 'PC' });
    expect(plain.load()).toBeNull();
    safe.clear();
    expect(safe.load()).toBeNull();
  });
});

describe('connection changes', () => {
  it('tells the screens whenever it changes', async () => {
    const c = make();
    await c.startPairing();
    expect(changes).toBeGreaterThan(1);
  });
});
