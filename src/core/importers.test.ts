import { describe, expect, it } from 'vitest';
import { convertSongFile, parseFreeShow, parseOpenLyrics } from './importers';
import { parseSong } from './parser';

// Invented songs, written in the shape of each program's files. Not real lyrics.
const OPENLYRICS = `<?xml version='1.0' encoding='UTF-8'?>
<song xmlns="http://openlyrics.info/namespace/2009/song" version="0.8" createdIn="OpenLP 2.4.6">
  <properties>
    <titles><title>Lantern on the Hill</title></titles>
    <authors><author>A. Tester</author></authors>
    <verseOrder>v1 c1 v2 c1</verseOrder>
  </properties>
  <lyrics>
    <verse name="v1"><lines>Walk the path by lantern light,<br/>Every step is bright &amp; clear</lines></verse>
    <verse name="c1"><lines><tag name="i">Hold the light up high,</tag><br/>Let it shine tonight</lines></verse>
    <verse name="v2"><lines><![CDATA[Morning comes & shadows run,]]><br/>Home is just ahead</lines></verse>
    <verse name="b1"><lines>Never used in the order</lines></verse>
  </lyrics>
</song>`;

const FREESHOW = JSON.stringify([
  'show-id-1',
  {
    name: 'River of Peace',
    category: 'songs',
    settings: { activeLayout: 'main' },
    slides: {
      a1: { group: 'verse', items: [{ lines: [{ text: [{ value: 'Down by the river' }] }, { text: [{ value: 'where the willows ' }, { value: 'bend' }] }] }] },
      b2: { group: 'chorus', items: [{ lines: [{ text: [{ value: 'Peace, peace, flowing free' }] }] }] },
      c3: { group: 'verse', items: [{ lines: [{ text: [{ value: 'Second verse words here' }] }] }] },
      d4: { group: 'verse', items: [{ lines: [{ text: [{ value: '' }] }] }] }
    },
    layouts: { main: { name: 'Default', slides: [{ id: 'a1' }, { id: 'b2' }, { id: 'c3' }, { id: 'b2' }, { id: 'missing' }] } }
  }
]);

describe('OpenLyrics (OpenLP)', () => {
  const song = parseOpenLyrics(OPENLYRICS);
  it('reads the title and follows the verse order, repeating the chorus', () => {
    expect(song?.title).toBe('Lantern on the Hill');
    const parsed = parseSong(song?.source ?? '', { title: song?.title ?? '' });
    expect(parsed.sections.map((s) => s.label)).toEqual(['Verse 1', 'Chorus 1', 'Verse 2', 'Chorus 1']);
  });
  it('turns line breaks into lines, and strips tags, entities and CDATA', () => {
    const parsed = parseSong(song?.source ?? '');
    expect(parsed.sections[0]?.slides[0]?.lines).toEqual(['Walk the path by lantern light,', 'Every step is bright & clear']);
    expect(parsed.sections[1]?.slides[0]?.lines[0]).toBe('Hold the light up high,');
    expect(parsed.sections[2]?.slides[0]?.lines[0]).toBe('Morning comes & shadows run,');
  });
  it('uses the order of the file when there is no verse order', () => {
    const without = OPENLYRICS.replace(/<verseOrder>.*<\/verseOrder>/, '');
    const parsed = parseSong(parseOpenLyrics(without)?.source ?? '');
    expect(parsed.sections.map((s) => s.label)).toEqual(['Verse 1', 'Chorus 1', 'Verse 2', 'Bridge 1']);
  });
  it('rejects anything that is not OpenLyrics', () => {
    expect(parseOpenLyrics('<html><body>hello</body></html>')).toBeNull();
    expect(parseOpenLyrics('not xml at all')).toBeNull();
    expect(parseOpenLyrics('<song><lyrics></lyrics></song>')).toBeNull();
  });
});

describe('FreeShow (.show)', () => {
  const song = parseFreeShow(FREESHOW);
  it('reads the name, follows the layout and skips empty slides and unknown ids', () => {
    expect(song?.title).toBe('River of Peace');
    const parsed = parseSong(song?.source ?? '');
    expect(parsed.sections.map((s) => s.label)).toEqual(['Verse 1', 'Chorus', 'Verse 2', 'Chorus']);
    expect(parsed.sections[0]?.slides[0]?.lines).toEqual(['Down by the river', 'where the willows bend']);
  });
  it('accepts the show object on its own, and falls back to slide order without a layout', () => {
    const [, show] = JSON.parse(FREESHOW) as [string, Record<string, unknown>];
    const { layouts, ...bare } = show;
    void layouts;
    const parsed = parseSong(parseFreeShow(JSON.stringify(bare))?.source ?? '');
    expect(parsed.sections).toHaveLength(3);
  });
  it('rejects things that are not shows', () => {
    expect(parseFreeShow('{ broken')).toBeNull();
    expect(parseFreeShow('[1,2,3]')).toBeNull();
    expect(parseFreeShow('{"name":"x","slides":{}}')).toBeNull();
  });
});

describe('convertSongFile', () => {
  it('picks the importer from the file name and passes other files through', () => {
    expect(convertSongFile('a.xml', OPENLYRICS)?.title).toBe('Lantern on the Hill');
    expect(convertSongFile('A.SHOW', FREESHOW)?.title).toBe('River of Peace');
    expect(convertSongFile('b.txt', 'Hello\nWorld')).toEqual({ title: '', source: 'Hello\nWorld' });
    expect(convertSongFile('bad.xml', '<nope/>')).toBeNull();
  });
});

