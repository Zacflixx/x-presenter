import { describe, expect, it } from 'vitest';
import { addUsage, buildReport, creditLine, isDay, MAX_USAGE, parseUsage, reportToCsv, reportToText, withSongInfo } from './licence';
import type { UsageEntry } from './licence';
import { parseSong } from './parser';

// Invented songs and numbers.
const entry = (day: string, songId: string, title: string, ccli: string | null = null, writer: string | null = null): UsageEntry => ({
  day,
  songId,
  title,
  writer,
  ccli,
  copyright: null
});

describe('parseSong licence lines', () => {
  it('reads {ccli}, {copyright} and {author}', () => {
    const s = parseSong('{title: Morning Light}\n{author: A. Writer}\n{ccli: 1234567}\n{copyright: 2020 Invented Music}\nVerse 1\nLine one\nLine two');
    expect(s).toMatchObject({ author: 'A. Writer', ccli: '1234567', copyright: '2020 Invented Music' });
  });
  it('leaves them out when there are none', () => {
    const s = parseSong('{title: T}\nVerse 1\nLine one');
    expect(s.ccli).toBeUndefined();
    expect(s.copyright).toBeUndefined();
  });
});

describe('withSongInfo', () => {
  const plain = 'Verse 1\nLine one\nLine two\n\nChorus\nSing it out';
  it('sets and replaces the details, keeping the words', () => {
    const a = withSongInfo(plain, { author: 'A. Writer', ccli: '99', copyright: 'C' });
    expect(parseSong(a)).toMatchObject({ author: 'A. Writer', ccli: '99', copyright: 'C' });
    const b = withSongInfo(a, { author: 'B. Other', ccli: null, copyright: 'C' });
    expect(parseSong(b)).toMatchObject({ author: 'B. Other', copyright: 'C' });
    expect(parseSong(b).ccli).toBeUndefined();
    expect(b.match(/\{author/g)).toHaveLength(1);
  });
  it('gives the same slides as the plain song', () => {
    const withInfo = parseSong(withSongInfo(plain, { author: 'A', ccli: '1', copyright: null }));
    const original = parseSong(plain);
    expect(withInfo.sections.map((s) => [s.label, s.slides.map((x) => x.lines)])).toEqual(original.sections.map((s) => [s.label, s.slides.map((x) => x.lines)]));
  });
  it('leaves a song with nothing to say exactly as it was', () => {
    expect(withSongInfo(plain, { author: null, ccli: null, copyright: null })).toBe(plain);
  });
  it('cannot be tricked into adding other directives', () => {
    const out = withSongInfo(plain, { author: 'X}\n{start_of_chorus', ccli: null, copyright: null });
    expect(out.split('\n').filter((l) => l.startsWith('{'))).toHaveLength(1);
  });
});

describe('creditLine', () => {
  it('joins what there is', () => {
    expect(creditLine({ author: 'A. Writer', ccli: '1234567', copyright: '2020 Invented Music' })).toBe('A. Writer · 2020 Invented Music · CCLI Song #1234567');
    expect(creditLine({ author: null, ccli: '5', copyright: null })).toBe('CCLI Song #5');
    expect(creditLine({ author: null, ccli: null, copyright: null })).toBeNull();
  });
});

describe('usage log', () => {
  it('notes a song once a day', () => {
    const e = entry('2026-12-06', 's1', 'One');
    const a = addUsage([], e);
    expect(addUsage(a, e)).toBe(a);
    expect(addUsage(a, entry('2026-12-07', 's1', 'One'))).toHaveLength(2);
    expect(addUsage(a, entry('2026-12-06', 's2', 'Two'))).toHaveLength(2);
  });
  it('keeps only the newest entries', () => {
    let list: readonly UsageEntry[] = [];
    for (let i = 0; i < MAX_USAGE + 5; i++) list = addUsage(list, entry('2026-12-06', `s${i}`, `T${i}`));
    expect(list).toHaveLength(MAX_USAGE);
    expect(list[0]?.songId).toBe('s5');
  });
  it('reads a saved log defensively', () => {
    expect(parseUsage('nope')).toEqual([]);
    const good = entry('2026-12-06', 's1', 'One', '12');
    expect(parseUsage([good, null, 5, { day: 'bad', songId: 's', title: 't' }, { day: '2026-12-06', songId: '', title: 't' }, { ...good, title: 'x'.repeat(500) }])).toHaveLength(2);
  });
});

describe('buildReport', () => {
  const usage = [
    entry('2026-11-01', 's1', 'Morning Light', '111', 'A. Writer'),
    entry('2026-11-08', 's1', 'Morning Light', '111', 'A. Writer'),
    entry('2026-11-08', 's2', 'Quiet Hill', null, null),
    entry('2026-10-01', 's3', 'Too Early', '333'),
    entry('2026-12-20', 's4', 'Too Late', '444')
  ];
  it('lists each song once in the period, with days and last shown', () => {
    const rows = buildReport(usage, '2026-11-01', '2026-11-30');
    expect(rows.map((r) => [r.title, r.days, r.lastShown])).toEqual([
      ['Morning Light', 2, '2026-11-08'],
      ['Quiet Hill', 1, '2026-11-08']
    ]);
  });
  it('counts the same CCLI number as one song, even if retitled', () => {
    const rows = buildReport([entry('2026-11-01', 'a', 'Old Name', '111'), entry('2026-11-09', 'b', 'New Name', '111')], '2026-11-01', '2026-11-30');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ title: 'New Name', days: 2 });
  });
  it('is inclusive of both ends and empty when nothing matches', () => {
    expect(buildReport(usage, '2026-11-08', '2026-11-08')).toHaveLength(2);
    expect(buildReport(usage, '2027-01-01', '2027-01-31')).toEqual([]);
  });
  it('writes CSV and text safely', () => {
    const rows = buildReport([entry('2026-11-01', 'a', '=SUM(A1)', '1', 'Smith, J'), entry('2026-11-02', 'b', 'Say "hi"\nnow', null)], '2026-11-01', '2026-11-30');
    const csv = reportToCsv(rows);
    expect(csv.startsWith('Song,Writer,CCLI song number,Copyright,Days shown,Last shown\r\n')).toBe(true);
    expect(csv).toContain("'=SUM(A1)");
    expect(csv).toContain('"Smith, J"');
    expect(csv).toContain('"Say ""hi""\nnow"');
    expect(reportToText(rows).split('\n').every((l) => l.split('\t').length === 6)).toBe(true);
  });
  it('checks dates', () => {
    expect(isDay('2026-12-06')).toBe(true);
    expect(isDay('2026-13-40')).toBe(false);
    expect(isDay('6 Dec')).toBe(false);
  });
});
