import { describe, expect, it } from 'vitest';
import { checkKey, checkVerifyUrl, parseClaim, parsePairingStart, parseServiceDetail, parseServiceList, parseSongDetail, parseSongList } from './xaltApi';

const SECRET = 'ab'.repeat(32);
const TOKEN = 'cd'.repeat(32);
const start = { version: 1, code: 'ABCD-EFGH', secret: SECRET, expiresAt: '2026-12-06T10:10:00Z', verifyUrl: 'https://xaltteams.com/app/connect?code=ABCD-EFGH' };

describe('checkVerifyUrl', () => {
  it('accepts the Xalt approval page only', () => {
    expect(checkVerifyUrl(start.verifyUrl)).toBe(start.verifyUrl);
    expect(checkVerifyUrl('https://www.xaltteams.com/app/connect?code=ABCD-EFGH')).not.toBeNull();
  });
  it('refuses other hosts, schemes, paths and tricks', () => {
    for (const bad of [
      'http://xaltteams.com/app/connect?code=A',
      'https://evil.com/app/connect?code=A',
      'https://xaltteams.com.evil.com/app/connect',
      'https://user:pw@xaltteams.com/app/connect',
      'https://xaltteams.com:8443/app/connect',
      'https://xaltteams.com/other',
      'javascript:alert(1)',
      'file:///C:/Windows/System32/calc.exe',
      'not a url',
      42,
      null,
      'https://xaltteams.com/app/connect?' + 'x'.repeat(600)
    ]) {
      expect(checkVerifyUrl(bad), String(bad).slice(0, 50)).toBeNull();
    }
  });
});

describe('parsePairingStart', () => {
  it('reads a good answer', () => {
    expect(parsePairingStart(start)).toEqual({ code: 'ABCD-EFGH', secret: SECRET, expiresAt: Date.parse('2026-12-06T10:10:00Z'), verifyUrl: start.verifyUrl });
  });
  it('refuses anything odd', () => {
    expect(parsePairingStart(null)).toBeNull();
    expect(parsePairingStart({ ...start, code: 'abcd' })).toBeNull();
    expect(parsePairingStart({ ...start, secret: 'short' })).toBeNull();
    expect(parsePairingStart({ ...start, expiresAt: 'soon' })).toBeNull();
    expect(parsePairingStart({ ...start, verifyUrl: 'https://evil.com/app/connect' })).toBeNull();
  });
});

describe('parseClaim', () => {
  it('reads the four states', () => {
    expect(parseClaim({ status: 'pending' })).toEqual({ status: 'pending' });
    expect(parseClaim({ status: 'expired' })).toEqual({ status: 'expired' });
    expect(parseClaim({ status: 'unknown' })).toEqual({ status: 'unknown' });
    expect(parseClaim({ status: 'approved', token: TOKEN })).toEqual({ status: 'approved', token: TOKEN });
  });
  it('refuses an approval without a proper key, and unknown states', () => {
    expect(parseClaim({ status: 'approved' })).toBeNull();
    expect(parseClaim({ status: 'approved', token: 'nope' })).toBeNull();
    expect(parseClaim({ status: 'maybe' })).toBeNull();
    expect(parseClaim('approved')).toBeNull();
  });
});

describe('lists', () => {
  it('reads services and drops bad ones', () => {
    const list = parseServiceList({
      services: [
        { id: 's1', title: 'Sunday Service', date: '2026-12-06', startsAt: '2026-12-06T10:00:00Z', teamName: 'Team A', songCount: 4 },
        { id: 's 2', title: 'Bad id', date: '2026-12-06' },
        { id: 's3', title: 'Bad date', date: 'soon' },
        { id: 's4', title: 'No team', date: '2026-12-13', songCount: -3 },
        null
      ]
    });
    expect(list?.map((s) => [s.id, s.teamName, s.songCount])).toEqual([
      ['s1', 'Team A', 4],
      ['s4', '', 0]
    ]);
    expect(parseServiceList({})).toBeNull();
  });
  it('reads songs, keys and hasChart', () => {
    const list = parseSongList({
      songs: [
        { id: 'a1', title: 'Morning Light', writer: 'A. Writer', ccli: '1234567', defaultKey: 'G', hasChart: true },
        { id: 'a2', title: 'Quiet Hill', defaultKey: 'H#', hasChart: 'yes' },
        { id: '../x', title: 'Bad id' },
        { id: 'a3', title: '' }
      ]
    });
    expect(list).toEqual([
      { id: 'a1', title: 'Morning Light', writer: 'A. Writer', ccli: '1234567', defaultKey: 'G', hasChart: true },
      { id: 'a2', title: 'Quiet Hill', writer: null, ccli: null, defaultKey: null, hasChart: false }
    ]);
  });
});

describe('details', () => {
  it('reads a service in the link-feed shape', () => {
    const service = parseServiceDetail({
      service: {
        id: 's1',
        title: 'Sunday Service',
        date: '2026-12-06',
        teamName: 'Team A',
        entries: [
          { kind: 'song', title: 'Morning Light', song: { title: 'Morning Light', writer: 'A. Writer', key: 'G', ccli: '1', chart: 'Verse 1\nLine' } },
          { kind: 'header', title: 'Welcome' },
          { kind: 'song', title: 'No chart', song: { title: 'No chart', chart: '' } }
        ]
      }
    });
    expect(service?.entries.map((e) => e.kind)).toEqual(['song', 'header']);
    expect(parseServiceDetail({ service: { id: 'x' } })).toBeNull();
    expect(parseServiceDetail({})).toBeNull();
  });
  it('reads a song, preferring the key sent, then the default, then the one asked for', () => {
    const base = { id: 'a1', title: 'Morning Light', writer: 'A. Writer', ccli: '1', chart: 'Verse 1\nLine' };
    expect(parseSongDetail({ song: { ...base, key: 'A', defaultKey: 'G' } })?.key).toBe('A');
    expect(parseSongDetail({ song: { ...base, defaultKey: 'G' } })?.key).toBe('G');
    expect(parseSongDetail({ song: base }, 'D')?.key).toBe('D');
    expect(parseSongDetail({ song: { ...base, chart: '   ' } })).toBeNull();
    expect(parseSongDetail({ song: { ...base, title: '' } })).toBeNull();
    expect(parseSongDetail(null)).toBeNull();
  });
  it('checks keys', () => {
    expect(['G', 'Bb', 'F#m', 'x', 'H', '', null].map(checkKey)).toEqual(['G', 'Bb', 'F#m', null, null, null, null]);
  });
});
