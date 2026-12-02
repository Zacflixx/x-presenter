import { describe, expect, it } from 'vitest';
import { classifySource, clampVolume, isShareId, sortSources } from './share';

describe('share ids', () => {
  it('accepts only the ids the system gives out', () => {
    for (const ok of ['screen:0:0', 'window:1234:0', 'screen:12:3']) expect(isShareId(ok), ok).toBe(true);
    for (const bad of ['', 'screen', 'screen:a:0', 'file:1:0', 'window:1:0; rm', '../x', 'screen:0:0:0', 'SCREEN:0:0']) {
      expect(isShareId(bad), bad).toBe(false);
    }
  });
  it('keeps the volume between 0 and 1', () => {
    expect(clampVolume(0.5)).toBe(0.5);
    expect(clampVolume(-1)).toBe(0);
    expect(clampVolume(7)).toBe(1);
    expect(clampVolume(0.123456)).toBe(0.12);
    expect(clampVolume(Number.NaN)).toBe(0.8);
  });
});

describe('classifySource', () => {
  const ctx = { projectorDisplayId: 2528732444, ownTitles: ['X-Presenter', 'Sunday Service'] };
  it('lets you share other screens and windows', () => {
    const screen = classifySource({ id: 'screen:99:0', name: 'Screen 2', thumbnail: null }, ctx);
    expect(screen).toMatchObject({ kind: 'screen', usable: true, reason: null });
    const chrome = classifySource({ id: 'window:55:0', name: 'Hymn video - YouTube - Google Chrome', thumbnail: 'data:x' }, ctx);
    expect(chrome).toMatchObject({ kind: 'window', usable: true, thumbnail: 'data:x' });
  });
  it('switches off the projector screen and this app\'s own windows, with a reason', () => {
    const projector = classifySource({ id: 'screen:2528732444:0', name: 'Screen 1', thumbnail: null }, ctx);
    expect(projector.usable).toBe(false);
    expect(projector.reason).toMatch(/projector screen/);
    const own = classifySource({ id: 'window:7:0', name: 'Sunday Service — X-Presenter', thumbnail: null }, ctx);
    expect(own.usable).toBe(false);
    expect(own.reason).toMatch(/X-Presenter window/);
    // Nothing is blocked when the projector is not open.
    expect(classifySource({ id: 'screen:2528732444:0', name: 'S', thumbnail: null }, { ...ctx, projectorDisplayId: null }).usable).toBe(true);
  });
  it('gives nameless sources a name and trims long ones', () => {
    expect(classifySource({ id: 'screen:1:0', name: '  ', thumbnail: null }, ctx).name).toBe('Screen');
    expect(classifySource({ id: 'window:1:0', name: '', thumbnail: null }, ctx).name).toBe('Window');
    expect(classifySource({ id: 'window:1:0', name: 'x'.repeat(500), thumbnail: null }, ctx).name).toHaveLength(120);
  });
  it('lists screens first, then windows by name', () => {
    const list = ['window:1:0|Zed', 'screen:2:0|Screen 2', 'window:3:0|Alpha', 'screen:1:0|Screen 1'].map((s) => {
      const [id, name] = s.split('|');
      return classifySource({ id: id ?? '', name: name ?? '', thumbnail: null }, { projectorDisplayId: null, ownTitles: [] });
    });
    expect(sortSources(list).map((s) => s.name)).toEqual(['Screen 1', 'Screen 2', 'Alpha', 'Zed']);
  });
});
