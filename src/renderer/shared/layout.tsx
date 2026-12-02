import { useCallback, useEffect, useRef, useState } from 'react';

function readNumber(key: string, fallback: number, min: number, max: number): number {
  try {
    const raw = window.localStorage.getItem(key);
    const value = raw === null ? NaN : Number(raw);
    return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
  } catch {
    return fallback;
  }
}

/** A number kept between runs (a panel width, say). Always stays within min and max. */
export function usePersistedNumber(key: string, fallback: number, min: number, max: number): readonly [number, (value: number) => void, () => void] {
  const [value, setValue] = useState(() => readNumber(`xp.${key}`, fallback, min, max));
  const set = useCallback(
    (next: number) => {
      const clamped = Math.min(max, Math.max(min, Math.round(next)));
      setValue(clamped);
      try {
        window.localStorage.setItem(`xp.${key}`, String(clamped));
      } catch {
        /* a full or blocked store only means the size is not remembered */
      }
    },
    [key, min, max]
  );
  const reset = useCallback(() => {
    setValue(fallback);
    try {
      window.localStorage.removeItem(`xp.${key}`);
    } catch {
      /* nothing to forget */
    }
  }, [key, fallback]);
  return [value, set, reset];
}

/** A true or false kept between runs (a section open or closed). */
export function usePersistedFlag(key: string, fallback: boolean): readonly [boolean, () => void] {
  const [value, setValue] = useState(() => readNumber(`xp.${key}`, fallback ? 1 : 0, 0, 1) === 1);
  const toggle = useCallback(() => {
    setValue((v) => {
      try {
        window.localStorage.setItem(`xp.${key}`, v ? '0' : '1');
      } catch {
        /* not remembered */
      }
      return !v;
    });
  }, [key]);
  return [value, toggle];
}

interface SplitterProps {
  /** "vertical" is a bar between side-by-side panels; "horizontal" is a bar between stacked panels. */
  readonly orientation: 'vertical' | 'horizontal';
  readonly label: string;
  /** The size of the panel being resized, and how a drag of `delta` pixels changes it. */
  readonly value: number;
  readonly direction: 1 | -1;
  readonly onChange: (value: number) => void;
  readonly onReset: () => void;
}

/**
 * A bar you drag to resize a panel. It also works from the keyboard (arrow keys, Shift for bigger steps)
 * and double-click puts the panel back to its normal size.
 */
export function Splitter({ orientation, label, value, direction, onChange, onReset }: SplitterProps): React.JSX.Element {
  const start = useRef<{ at: number; size: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const vertical = orientation === 'vertical';

  useEffect(() => {
    if (!dragging) return;
    document.body.style.userSelect = 'none';
    document.body.style.cursor = vertical ? 'col-resize' : 'row-resize';
    return () => {
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
    };
  }, [dragging, vertical]);

  return (
    <div
      className={`splitter ${vertical ? 'v' : 'h'}${dragging ? ' on' : ''}`}
      role="separator"
      aria-orientation={vertical ? 'vertical' : 'horizontal'}
      aria-label={label}
      aria-valuenow={Math.round(value)}
      tabIndex={0}
      title="Drag to resize. Double-click to reset."
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = { at: vertical ? e.clientX : e.clientY, size: value };
        setDragging(true);
      }}
      onPointerMove={(e) => {
        const s = start.current;
        if (!s) return;
        const delta = (vertical ? e.clientX : e.clientY) - s.at;
        onChange(s.size + delta * direction);
      }}
      onPointerUp={() => {
        start.current = null;
        setDragging(false);
      }}
      onPointerCancel={() => {
        start.current = null;
        setDragging(false);
      }}
      onDoubleClick={onReset}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 64 : 16;
        const grow = vertical ? (direction === 1 ? 'ArrowRight' : 'ArrowLeft') : direction === 1 ? 'ArrowDown' : 'ArrowUp';
        const shrink = vertical ? (direction === 1 ? 'ArrowLeft' : 'ArrowRight') : direction === 1 ? 'ArrowUp' : 'ArrowDown';
        if (e.key === grow) {
          e.preventDefault();
          e.stopPropagation();
          onChange(value + step);
        } else if (e.key === shrink) {
          e.preventDefault();
          e.stopPropagation();
          onChange(value - step);
        } else if (e.key === 'Home' || e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          onReset();
        }
      }}
    />
  );
}
