import { describe, expect, it } from 'vitest';
import { buildRemoteUrl, parseRemoteCommand, pickLanAddress } from './remote';

describe('parseRemoteCommand', () => {
  it('accepts the simple commands', () => {
    for (const type of ['next', 'prev', 'blank', 'logo', 'clear', 'live']) {
      expect(parseRemoteCommand({ type })).toEqual({ type });
    }
  });
  it('accepts a valid jump', () => {
    expect(parseRemoteCommand({ type: 'jump', itemIndex: 1, sectionIndex: 2 })).toEqual({
      type: 'jump',
      itemIndex: 1,
      sectionIndex: 2
    });
  });
  it('accepts a jump to a slide and rejects a bad slide index', () => {
    expect(parseRemoteCommand({ type: 'jump', itemIndex: 0, sectionIndex: 1, slideIndex: 2 })).toEqual({
      type: 'jump',
      itemIndex: 0,
      sectionIndex: 1,
      slideIndex: 2
    });
    expect(parseRemoteCommand({ type: 'jump', itemIndex: 0, sectionIndex: 1, slideIndex: -3 })).toBeNull();
  });
  it('accepts Clear All, the shared screen, props and music', () => {
    for (const type of ['clearAll', 'share/toggle', 'audio/toggle', 'audio/stop']) {
      expect(parseRemoteCommand({ type })).toEqual({ type });
    }
    expect(parseRemoteCommand({ type: 'prop/show', id: 'abc' })).toEqual({ type: 'prop/show', id: 'abc' });
    expect(parseRemoteCommand({ type: 'prop/show', id: null })).toEqual({ type: 'prop/show', id: null });
    expect(parseRemoteCommand({ type: 'prop/show', id: '' })).toBeNull();
    expect(parseRemoteCommand({ type: 'prop/show', id: 'x'.repeat(101) })).toBeNull();
    expect(parseRemoteCommand({ type: 'prop/show' })).toBeNull();
    // Things the phone must never do.
    expect(parseRemoteCommand({ type: 'share/start', sourceId: 'screen:1', name: 'x', audio: true })).toBeNull();
    expect(parseRemoteCommand({ type: 'audio/play', file: 'a.mp3' })).toBeNull();
    expect(parseRemoteCommand({ type: 'song/delete', id: 'a' })).toBeNull();
  });
  it('rejects anything else', () => {
    expect(parseRemoteCommand(null)).toBeNull();
    expect(parseRemoteCommand('next')).toBeNull();
    expect(parseRemoteCommand([])).toBeNull();
    expect(parseRemoteCommand({ type: 'delete-everything' })).toBeNull();
    expect(parseRemoteCommand({ type: 'jump', itemIndex: -1, sectionIndex: 0 })).toBeNull();
    expect(parseRemoteCommand({ type: 'jump', itemIndex: 1.5, sectionIndex: 0 })).toBeNull();
    expect(parseRemoteCommand({ type: 'jump', itemIndex: '1', sectionIndex: 0 })).toBeNull();
  });
});

describe('pickLanAddress', () => {
  it('prefers a home Wi-Fi address and skips loopback and link-local', () => {
    const address = pickLanAddress({
      lo: [{ address: '127.0.0.1', family: 'IPv4', internal: true }],
      vpn: [{ address: '172.20.1.5', family: 'IPv4', internal: false }],
      wifi: [
        { address: 'fe80::1', family: 'IPv6', internal: false },
        { address: '192.168.1.42', family: 4, internal: false }
      ],
      auto: [{ address: '169.254.9.9', family: 'IPv4', internal: false }]
    });
    expect(address).toBe('192.168.1.42');
  });
  it('returns null when there is no network', () => {
    expect(pickLanAddress({ lo: [{ address: '127.0.0.1', family: 'IPv4', internal: true }] })).toBeNull();
    expect(pickLanAddress({})).toBeNull();
  });
  it('builds the phone address', () => {
    expect(buildRemoteUrl('192.168.1.42', 8080, 'abc')).toBe('http://192.168.1.42:8080/?k=abc');
  });
});
