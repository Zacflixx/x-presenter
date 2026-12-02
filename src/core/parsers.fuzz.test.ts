import { describe, expect, it } from 'vitest';
import { lookupPassage, parseReference } from './bible';
import type { BibleData } from './bible';
import { parseFreeShow, parseOpenLyrics } from './importers';
import { parseSong } from './parser';
import { splitProse } from './prose';
import { styleFor } from './style';

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PIECES = [
  'Verse 1', 'Chorus', '[G]', '[C]', '[Am7]', '[softly]', '{title: x}', '{soc}', '{eoc}', '{chorus}', '{start_of_verse: V}', '{c: Bridge}',
  '\n', '\n\n', '\r\n', ' ', '  ', '\t', 'Amazing grace', 'sweet', "it's", '“quoted”', '<b>', '&amp;', 'é', '😀', '[', ']', '{', '}',
  '\\', '#', ':', ';', '.', ',', '1', '23', '-', 'John 3:16', 'Psalm', '<verse name="v1">', '</verse>', '<lines>', '<br/>', '"slides"', '\u0000', '﻿'
];

function randomText(rand: () => number, parts = 40): string {
  let out = '';
  const n = Math.floor(rand() * parts);
  for (let i = 0; i < n; i++) out += PIECES[Math.floor(rand() * PIECES.length)] ?? '';
  return out;
}

const BIBLE: BibleData = {
  name: 'T',
  abbreviation: 'T',
  licence: '',
  books: [
    { id: 'JHN', chapters: [['a', 'b'], ['c', '', 'e']] },
    { id: 'JUD', chapters: [['x', 'y', 'z']] }
  ]
};

describe('parsers never throw and keep their promises, whatever they are given', () => {
  it('song parser: slides are never empty and chords stay inside their lines', () => {
    const rand = mulberry32(2026);
    for (let i = 0; i < 3000; i++) {
      const text = randomText(rand);
      const song = parseSong(text, { maxLinesPerSlide: Math.floor(rand() * 12) - 2 });
      expect(song.title.length).toBeGreaterThan(0);
      const labels = new Set<string>();
      for (const section of song.sections) {
        expect(section.slides.length, text).toBeGreaterThan(0);
        expect(labels.has(section.id), text).toBe(false);
        labels.add(section.id);
        for (const slide of section.slides) {
          expect(slide.lines.length, text).toBeGreaterThan(0);
          expect(slide.lines.every((l) => l.trim() !== ''), text).toBe(true);
          if (slide.chords) {
            expect(slide.chords.length, text).toBe(slide.lines.length);
            slide.chords.forEach((marks, line) => {
              for (const mark of marks) {
                expect(mark.at, text).toBeGreaterThanOrEqual(0);
                expect(mark.at, text).toBeLessThanOrEqual(slide.lines[line]?.length ?? 0);
              }
            });
          }
        }
      }
    }
  });

  it('prose splitter: every piece fits and no words are lost', () => {
    const rand = mulberry32(7);
    for (let i = 0; i < 2000; i++) {
      const text = randomText(rand, 80);
      const max = 40 + Math.floor(rand() * 200);
      const pieces = splitProse(text, max);
      for (const p of pieces) {
        // A single word longer than the limit cannot be split at a space, so it is the one allowed exception.
        if (p.includes(' ')) expect(p.length, text).toBeLessThanOrEqual(Math.max(max, 40));
        expect(p, text).toBe(p.trim());
        expect(p.length, text).toBeGreaterThan(0);
      }
      const words = (s: string): string[] => s.split(/\s+/).filter((w) => w !== '');
      expect(words(pieces.join(' ')), text).toEqual(words(text));
    }
  });

  it('importers, Bible references and backgrounds give a result or a message, never an exception', () => {
    const rand = mulberry32(99);
    for (let i = 0; i < 2000; i++) {
      const text = randomText(rand);
      expect(() => parseOpenLyrics(text), text).not.toThrow();
      expect(() => parseFreeShow(text), text).not.toThrow();
      expect(() => parseReference(text), text).not.toThrow();
      const passage = lookupPassage(BIBLE, text);
      if (passage.ok) {
        expect(passage.verses.length, text).toBeGreaterThan(0);
        expect(passage.verses.every((v) => v.text !== ''), text).toBe(true);
      } else {
        expect(passage.error.length, text).toBeGreaterThan(0);
      }
      const hex = (): string => `#${Math.floor(rand() * 0xffffff).toString(16).padStart(6, '0')}`;
      const style = styleFor({ kind: 'gradient', from: rand() < 0.1 ? text : hex(), to: hex(), angle: rand() * 800 - 200 });
      expect(style.contrast, text).toBeGreaterThanOrEqual(4.4);
      expect(style.overlay).toBeGreaterThanOrEqual(0);
      expect(style.overlay).toBeLessThanOrEqual(0.85);
    }
  });
});
