import type { Background, StageStyle } from './types';

// ---- Defaults ----

export const DEFAULT_BACKGROUND: Background = { kind: 'gradient', from: '#14234a', to: '#070b17', angle: 180 };
/** Backgrounds that come with the app. Pictures are never bundled: churches import their own. */
export const BUILT_IN_BACKGROUNDS: ReadonlyArray<{ readonly name: string; readonly background: Background }> = [
  { name: 'Night blue', background: DEFAULT_BACKGROUND },
  { name: 'Deep teal', background: { kind: 'gradient', from: '#0f3a3a', to: '#061214', angle: 180 } },
  { name: 'Plum', background: { kind: 'gradient', from: '#3a1c5c', to: '#10091a', angle: 160 } },
  { name: 'Warm dusk', background: { kind: 'gradient', from: '#5a2a1c', to: '#150b0a', angle: 180 } },
  { name: 'Forest', background: { kind: 'gradient', from: '#1c4a2c', to: '#07140b', angle: 135 } },
  { name: 'Charcoal', background: { kind: 'color', color: '#1c1c1e' } },
  { name: 'Black', background: { kind: 'color', color: '#000000' } },
  { name: 'Paper', background: { kind: 'color', color: '#f5f0e0' } }
];

export function sameBackground(a: Background, b: Background): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'color' && b.kind === 'color') return a.color.toLowerCase() === b.color.toLowerCase();
  if (a.kind === 'gradient' && b.kind === 'gradient') {
    return a.from.toLowerCase() === b.from.toLowerCase() && a.to.toLowerCase() === b.to.toLowerCase() && a.angle === b.angle;
  }
  if (a.kind === 'video' && b.kind === 'video') return a.file === b.file;
  return a.kind === 'image' && b.kind === 'image' && a.file === b.file;
}

export const WHITE = '#ffffff';
export const DARK_TEXT = '#0b1020';
/** WCAG AA for normal text. */
export const AA = 4.5;
const MAX_OVERLAY = 0.85;

// ---- Contrast maths (WCAG 2.x) ----

export function isHexColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value);
}

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

/** Relative luminance from 0-255 red, green and blue values. */
export function luminanceOfRgb(r: number, g: number, b: number): number {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** Relative luminance of #rrggbb, 0 (black) to 1 (white). Invalid input counts as black. */
export function luminance(hex: string): number {
  if (!isHexColor(hex)) return 0;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastBetween(lumA: number, lumB: number): number {
  const hi = Math.max(lumA, lumB);
  const lo = Math.min(lumA, lumB);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * How strong a black overlay must be so that white text reaches AA even over the brightest
 * part of a background with luminance `maxLum`. 0 when no overlay is needed.
 */
export function overlayFor(maxLum: number): number {
  const lum = Math.min(1, Math.max(0, maxLum));
  // White text (luminance 1) needs the background below (1.05 / AA) - 0.05.
  const limit = 1.05 / AA - 0.05;
  if (lum <= limit) return 0;
  return Math.min(MAX_OVERLAY, Math.max(0, 1 - limit / lum) + 0.02);
}

/** Luminance of a colour after a black overlay of the given strength. */
function darkened(lum: number, overlay: number): number {
  return lum * (1 - overlay);
}

function clampAngle(angle: number): number {
  return Number.isFinite(angle) ? Math.min(360, Math.max(0, Math.round(angle))) : 180;
}

function safeColor(value: string, fallback: string): string {
  return isHexColor(value) ? value : fallback;
}

/**
 * Turns a background into drawing instructions. Text is white unless every colour in the
 * background is light enough for dark text. Where neither passes, a black overlay is added.
 * The result always has a contrast of at least 4.5, up to the 85% overlay limit.
 */
export function styleFor(background: Background): StageStyle {
  if (background.kind === 'image' || background.kind === 'video') {
    const maxLum = Math.min(1, Math.max(0, background.maxLuminance));
    const overlay = overlayFor(maxLum);
    return {
      base: '#0c1730',
      image: background.kind === 'image' ? background.file : background.poster,
      video: background.kind === 'video' ? background.file : null,
      overlay,
      textColor: WHITE,
      contrast: contrastBetween(1, darkened(maxLum, overlay))
    };
  }

  const colors =
    background.kind === 'color'
      ? [safeColor(background.color, '#0c1730')]
      : [safeColor(background.from, '#14234a'), safeColor(background.to, '#070b17')];
  const base =
    background.kind === 'color'
      ? colors[0] ?? '#0c1730'
      : `linear-gradient(${clampAngle(background.angle)}deg, ${colors[0]}, ${colors[1]})`;
  const lums = colors.map(luminance);
  const lightest = Math.max(...lums);
  const darkest = Math.min(...lums);

  // Dark text on a light background: every colour must pass.
  const darkTextContrast = contrastBetween(luminance(DARK_TEXT), darkest);
  const whiteContrast = contrastBetween(1, lightest);
  if (whiteContrast >= AA) {
    return { base, image: null, video: null, overlay: 0, textColor: WHITE, contrast: whiteContrast };
  }
  if (darkTextContrast >= AA) {
    return { base, image: null, video: null, overlay: 0, textColor: DARK_TEXT, contrast: darkTextContrast };
  }
  const overlay = overlayFor(lightest);
  return {
    base,
    image: null,
    video: null,
    overlay,
    textColor: WHITE,
    contrast: contrastBetween(1, darkened(lightest, overlay))
  };
}

export function formatContrast(ratio: number): string {
  return `${ratio.toFixed(1)}:1`;
}
