import { describe, expect, it } from 'vitest';
import { resolveRange } from './range';

describe('resolveRange', () => {
  it('sends everything when there is no range', () => {
    expect(resolveRange(100, null)).toEqual({ ok: true, partial: false, start: 0, end: 99 });
  });
  it('handles open, closed and last-N ranges', () => {
    expect(resolveRange(100, 'bytes=10-')).toEqual({ ok: true, partial: true, start: 10, end: 99 });
    expect(resolveRange(100, 'bytes=10-19')).toEqual({ ok: true, partial: true, start: 10, end: 19 });
    expect(resolveRange(100, 'bytes=-20')).toEqual({ ok: true, partial: true, start: 80, end: 99 });
    expect(resolveRange(100, 'bytes=90-500')).toEqual({ ok: true, partial: true, start: 90, end: 99 });
  });
  it('refuses ranges outside the file', () => {
    expect(resolveRange(100, 'bytes=100-')).toEqual({ ok: false });
    expect(resolveRange(100, 'bytes=50-10')).toEqual({ ok: false });
  });
  it('ignores a header it does not understand', () => {
    expect(resolveRange(100, 'items=1-2').ok).toBe(true);
  });
});
