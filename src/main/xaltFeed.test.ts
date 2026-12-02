import { describe, expect, it } from 'vitest';
import { fetchXaltFeed } from './xaltFeed';
import type { FetchLike } from './xaltFeed';

const reply = (status: number, body: string): FetchLike => () => Promise.resolve({ ok: status >= 200 && status < 300, status, text: () => Promise.resolve(body) });
const good = JSON.stringify({ version: 1, services: [{ id: 'a', title: 'T', date: '2026-01-04', entries: [] }] });

describe('fetchXaltFeed', () => {
  it('reads a good feed', async () => {
    const r = await fetchXaltFeed('https://x.test/presenter/a', reply(200, good));
    expect(r.ok && r.feed.services).toHaveLength(1);
  });
  it('turns every failure into a message', async () => {
    expect((await fetchXaltFeed('u', reply(404, ''))).ok).toBe(false);
    expect((await fetchXaltFeed('u', reply(500, ''))).ok).toBe(false);
    expect((await fetchXaltFeed('u', reply(200, 'not json'))).ok).toBe(false);
    expect((await fetchXaltFeed('u', reply(200, 'x'.repeat(4_000_001)))).ok).toBe(false);
    const down = await fetchXaltFeed('u', () => Promise.reject(new Error('offline')));
    expect(down.ok).toBe(false);
  });
  it('never sends a redirect on', async () => {
    let seen = '';
    await fetchXaltFeed('u', (_u, init) => {
      seen = init.redirect;
      return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(good) });
    });
    expect(seen).toBe('error');
  });
});
