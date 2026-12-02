import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';

export interface FitResult {
  /** Font size actually used, in pixels of this box. */
  readonly fontPx: number;
  /** Font size converted to a 1080p screen, so the number means the same on any display. */
  readonly pt1080: number;
  readonly lines: number;
  /** False when even the smallest allowed size does not fit. */
  readonly fits: boolean;
  readonly minPt: number;
  readonly maxPt: number;
}

interface FitTextProps {
  readonly lines: readonly string[];
  /** Replaces the plain text (used for lyrics with chords). contentKey must change when it does. */
  readonly content?: React.ReactNode;
  readonly contentKey?: string;
  /** Smallest / largest font size as a fraction of the box height. Defaults match 40 pt and 104 pt on 1080p. */
  readonly minPerHeight?: number;
  readonly maxPerHeight?: number;
  readonly onFit?: (result: FitResult) => void;
}

export const MIN_PT = 40;
export const MAX_PT = 104;
export const LINE_HEIGHT = 1.28;

/**
 * Shows lyrics at the largest size that still fits the box (binary search on font size),
 * and reports what it chose. The box must have a definite size from CSS.
 */
export function FitText({
  lines,
  content,
  contentKey,
  minPerHeight = MIN_PT / 1080,
  maxPerHeight = MAX_PT / 1080,
  onFit
}: FitTextProps): React.JSX.Element {
  const boxRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const onFitRef = useRef(onFit);
  useEffect(() => {
    onFitRef.current = onFit;
  }, [onFit]);

  const fit = useCallback(() => {
    const box = boxRef.current;
    const text = textRef.current;
    if (!box || !text) return;
    const width = box.clientWidth;
    const height = box.clientHeight;
    if (width === 0 || height === 0) return;
    // Sizes are measured against the whole screen (the stage), not the padded text box,
    // so "88 pt" means the same thing on every display.
    const screenHeight = box.closest<HTMLElement>('.stage')?.clientHeight || height;
    const minPx = Math.max(8, Math.round(screenHeight * minPerHeight));
    const maxPx = Math.max(minPx, Math.round(screenHeight * maxPerHeight));
    const fitsAt = (px: number): boolean => {
      text.style.fontSize = `${px}px`;
      return text.scrollWidth <= width && text.offsetHeight <= height;
    };
    let lo = minPx;
    let hi = maxPx;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (fitsAt(mid)) lo = mid;
      else hi = mid - 1;
    }
    const fits = fitsAt(lo);
    const scale = 1080 / screenHeight;
    onFitRef.current?.({
      fontPx: lo,
      pt1080: Math.round(lo * scale),
      lines: Math.max(1, Math.round(text.offsetHeight / (lo * LINE_HEIGHT))),
      fits,
      minPt: Math.round(minPx * scale),
      maxPt: Math.round(maxPx * scale)
    });
  }, [minPerHeight, maxPerHeight]);

  // Re-fit when the words change, not when a new array with the same words arrives.
  const text = lines.join('\n');
  const refitKey = contentKey ?? text;
  useLayoutEffect(() => {
    fit();
  }, [refitKey, fit]);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const observer = new ResizeObserver(() => fit());
    observer.observe(box);
    return () => observer.disconnect();
  }, [fit]);

  return (
    <div ref={boxRef} className="fit-box">
      <div ref={textRef} className="fit-text">
        {content ?? text}
      </div>
    </div>
  );
}
