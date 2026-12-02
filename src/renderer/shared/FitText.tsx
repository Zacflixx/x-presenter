import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';

interface FitTextProps {
  readonly lines: readonly string[];
  readonly maxFontPx?: number;
  readonly minFontPx?: number;
  readonly className?: string;
}

/**
 * Shows lyrics at the largest size that still fits the box (binary search on font size).
 * The box must have a definite size from CSS.
 */
export function FitText({ lines, maxFontPx = 400, minFontPx = 10, className }: FitTextProps): React.JSX.Element {
  const boxRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);

  const fit = useCallback(() => {
    const box = boxRef.current;
    const text = textRef.current;
    if (!box || !text) return;
    const width = box.clientWidth;
    const height = box.clientHeight;
    if (width === 0 || height === 0) return;
    let lo = minFontPx;
    let hi = maxFontPx;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      text.style.fontSize = `${mid}px`;
      if (text.scrollWidth <= width && text.offsetHeight <= height) lo = mid;
      else hi = mid - 1;
    }
    text.style.fontSize = `${lo}px`;
  }, [minFontPx, maxFontPx]);

  useLayoutEffect(() => {
    fit();
  }, [lines, fit]);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const observer = new ResizeObserver(() => fit());
    observer.observe(box);
    return () => observer.disconnect();
  }, [fit]);

  return (
    <div ref={boxRef} className={`fit-box ${className ?? ''}`}>
      <div ref={textRef} className="fit-text">
        {lines.join('\n')}
      </div>
    </div>
  );
}
