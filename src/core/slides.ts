import type { Slide, TextLine } from './types';

export const DEFAULT_MAX_LINES = 4;
export const MAX_LINES_LIMIT = 8;

/** Keeps the limit sensible: a whole number from 1 to 8. */
export function clampLines(value: number): number {
  return Number.isFinite(value) ? Math.min(MAX_LINES_LIMIT, Math.max(1, Math.round(value))) : DEFAULT_MAX_LINES;
}

/**
 * Splits lines into slides of at most `maxLines`, as evenly as possible
 * (6 lines becomes 3+3, not 4+2). Chords travel with their lines.
 * Never returns an empty list for non-empty input.
 */
export function splitLines(lines: readonly TextLine[], maxLines: number = DEFAULT_MAX_LINES): Slide[] {
  const clean = lines.map((l) => ({ text: l.text.trim(), chords: l.chords, src: l.src })).filter((l) => l.text.length > 0);
  if (clean.length === 0) return [];
  const max = Math.max(1, Math.floor(maxLines));
  const slideCount = Math.ceil(clean.length / max);
  const perSlide = Math.ceil(clean.length / slideCount);
  const slides: Slide[] = [];
  for (let i = 0; i < clean.length; i += perSlide) {
    const chunk = clean.slice(i, i + perSlide);
    const hasChords = chunk.some((l) => l.chords.length > 0);
    const src = chunk.flatMap((l) => (l.src === undefined ? [] : [l.src]));
    slides.push({
      lines: chunk.map((l) => l.text),
      ...(hasChords ? { chords: chunk.map((l) => l.chords) } : {}),
      ...(src.length === chunk.length ? { src } : {})
    });
  }
  return slides;
}

/** Plain-text version of `splitLines`, for text with no chords. */
export function splitIntoSlides(lines: readonly string[], maxLines: number = DEFAULT_MAX_LINES): Slide[] {
  return splitLines(lines.map((text) => ({ text, chords: [] })), maxLines);
}
