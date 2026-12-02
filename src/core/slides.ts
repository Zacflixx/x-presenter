import type { Slide } from './types';

export const DEFAULT_MAX_LINES = 4;

/**
 * Splits lines into slides of at most `maxLines`, as evenly as possible
 * (6 lines becomes 3+3, not 4+2). Never returns an empty list for non-empty input.
 */
export function splitIntoSlides(lines: readonly string[], maxLines: number = DEFAULT_MAX_LINES): Slide[] {
  const clean = lines.map((l) => l.trim()).filter((l) => l.length > 0);
  if (clean.length === 0) return [];
  const max = Math.max(1, Math.floor(maxLines));
  const slideCount = Math.ceil(clean.length / max);
  const perSlide = Math.ceil(clean.length / slideCount);
  const slides: Slide[] = [];
  for (let i = 0; i < clean.length; i += perSlide) {
    slides.push({ lines: clean.slice(i, i + perSlide) });
  }
  return slides;
}
