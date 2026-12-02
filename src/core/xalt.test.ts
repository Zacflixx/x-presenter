import { describe, expect, it } from 'vitest';
import { checkLink, maskLink, parseConnectUrl, parseFeed, planService, songKey, songSource } from './xalt';

const TOKEN = 'abcdefghijklmnopqrstuvwxyz0123456789';
const feed = {
  version: 1,
  generatedAt: '2026-12-02T10:00:00Z',
  services: [
    {
      id: 's1',
      title: 'Sunday Service',
      date: '2026-12-06',
      teamName: 'Invented Team',
      entries: [
        { kind: 'header', title: 'Opening' },
        { kind: 'item', title: 'Welcome and notices', notes: 'Pastor leads' },
        { kind: 'song', title: 'Test Song', notes: 'Hold the end', durationMinutes: 5, song: { title: 'Test Song', writer: 'A. Writer', key: 'G', ccli: '123', chart: '[G]Line one\n[C]Line two' } },
        { kind: 'item', title: 'Offering' },
        { kind: 'song', title: 'No chart', song: { title: 'No chart', chart: '' } },
        { kind: 'banana', title: 'x' },
      ],
    },
    { id: '', title: 'Bad', date: '2026-12-06' },
    { id: 's3', title: 'Bad date', date: '2026-02-31' },
  ],
};

describe('parseFeed', () => {
  it('keeps what is valid and drops the rest', () => {
    const r = parseFeed(feed);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.feed.services).toHaveLength(1);
    expect(r.feed.services[0]?.entries.map((e) => e.kind)).toEqual(['header', 'item', 'song', 'item']);
  });
  it('refuses other versions and junk', () => {
    expect(parseFeed({ ...feed, version: 2 }).ok).toBe(false);
    for (const bad of [null, 5, 'x', [], {}]) expect(parseFeed(bad).ok).toBe(false);
  });
  it('ignores a bad key and over-long text', () => {
    const r = parseFeed({ version: 1, services: [{ id: 'a', title: 'T', date: '2026-01-01', entries: [{ kind: 'song', title: 'S', song: { title: 'S', key: 'H#', chart: 'x'.repeat(70000) } }] }] });
    expect(r.ok && r.feed.services[0]?.entries[0]?.song?.key).toBeNull();
    expect(r.ok && r.feed.services[0]?.entries[0]?.song?.chart.length).toBe(65536);
  });
});

describe('planService', () => {
  it('maps songs, welcome and other items, and skips headings', () => {
    const r = parseFeed(feed);
    if (!r.ok || !r.feed.services[0]) throw new Error('feed');
    const plan = planService(r.feed.services[0]);
    expect(plan.date).toBe('2026-12-06');
    expect(plan.items.map((i) => (i.type === 'song' ? 'song' : i.draft.kind))).toEqual(['welcome', 'song', 'notice']);
    const song = plan.items[1];
    expect(song?.type === 'song' && song.cue).toBe('Hold the end');
  });
  it('adds missing directives but never duplicates them', () => {
    const base = { title: 'T', writer: 'W', key: 'D', ccli: '9', chart: '[D]Hi' };
    const out = songSource(base);
    expect(out).toContain('{title: T}');
    expect(out).toContain('{key: D}');
    expect(out).toContain('{author: W}');
    expect(songSource({ ...base, chart: '{title: Own}\n{key: E}\n[E]Hi' })).not.toContain('{key: D}');
  });
});

describe('checkLink', () => {
  it('accepts an https presenter link', () => {
    expect(checkLink(` https://xaltteams.com/presenter/${TOKEN}.json `).ok).toBe(true);
    expect(checkLink(`http://localhost:3000/presenter/${TOKEN}.json`).ok).toBe(true);
  });
  it('refuses anything else', () => {
    for (const bad of ['', 'nope', `http://xaltteams.com/presenter/${TOKEN}.json`, 'https://xaltteams.com/presenter/short.json', `https://u:p@xaltteams.com/presenter/${TOKEN}.json`, `file:///presenter/${TOKEN}.json`, `https://xaltteams.com/other/${TOKEN}.json`]) {
      expect(checkLink(bad).ok, bad).toBe(false);
    }
  });
  it('hides the secret', () => {
    expect(maskLink(`https://xaltteams.com/presenter/${TOKEN}.json`)).toBe('https://xaltteams.com/presenter/abcd....json');
  });
});

describe('songKey', () => {
  it('ignores case and punctuation', () => {
    expect(songKey('  Test-Song! ')).toBe(songKey('test song'));
  });
});

describe('parseConnectUrl', () => {
  const hex = 'ab12'.repeat(16);
  const good = `https://xaltteams.com/presenter/${hex}.json`;
  const make = (link: string, extra = ''): string => `xpresenter://xalt?link=${encodeURIComponent(link)}${extra}`;

  it('accepts the Xalt shape, with or without a service', () => {
    expect(parseConnectUrl(make(good))).toEqual({ ok: true, link: good, host: 'xaltteams.com', serviceId: null });
    expect(parseConnectUrl(make(good, '&service=svc_123-AB'))).toMatchObject({ ok: true, serviceId: 'svc_123-AB' });
    expect(parseConnectUrl(make(`https://WWW.XaltTeams.com/presenter/${hex}.json`))).toMatchObject({ ok: true, host: 'www.xaltteams.com' });
  });
  it('accepts the site you already use, and only that extra site', () => {
    const other = `https://staging.example.org/presenter/${hex}.json`;
    expect(parseConnectUrl(make(other)).ok).toBe(false);
    expect(parseConnectUrl(make(other), ['staging.example.org']).ok).toBe(true);
  });
  it('refuses anything that is not exactly that shape', () => {
    const refused = [
      'https://xaltteams.com/?link=x',
      'xpresenter://evil?link=' + encodeURIComponent(good),
      'xpresenter://xalt/extra?link=' + encodeURIComponent(good),
      'xpresenter://xalt',
      'xpresenter://xalt?link=',
      make(`http://xaltteams.com/presenter/${hex}.json`),
      make(`https://xaltteams.com.evil.com/presenter/${hex}.json`),
      make(`https://evil.com/presenter/${hex}.json`),
      make(`https://user:pw@xaltteams.com/presenter/${hex}.json`),
      make(`https://xaltteams.com:8443/presenter/${hex}.json`),
      make(`https://xaltteams.com/presenter/${hex}.json?x=1`),
      make(`https://xaltteams.com/presenter/${hex}.json#x`),
      make(`https://xaltteams.com/presenter/${hex.toUpperCase()}.json`),
      make(`https://xaltteams.com/presenter/short.json`),
      make(`https://xaltteams.com/other/${hex}.json`),
      make(good, '&service=' + encodeURIComponent('a b')),
      make(good, '&service=a&service=b'),
      make(good) + '&link=' + encodeURIComponent(good),
      'xpresenter://xalt?link=' + 'x'.repeat(3000)
    ];
    for (const r of refused) expect(parseConnectUrl(r).ok, r.slice(0, 80)).toBe(false);
  });
});
