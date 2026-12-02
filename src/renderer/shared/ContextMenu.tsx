import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';

export type MenuEntry =
  | { readonly label: string; readonly onSelect: () => void; readonly hint?: string; readonly disabled?: boolean }
  | 'separator';

interface Open {
  readonly x: number;
  readonly y: number;
  readonly entries: readonly MenuEntry[];
}

/**
 * A right-click menu that works with the mouse and the keyboard (Shift+F10 or the menu key, arrows, Enter, Escape).
 * `open(event, entries)` goes in an element's onContextMenu; `menu` is drawn once near the top of the page.
 */
export function useContextMenu(): { readonly open: (event: ReactMouseEvent, entries: readonly MenuEntry[]) => void; readonly menu: React.JSX.Element | null } {
  const [state, setState] = useState<Open | null>(null);
  const open = useCallback((event: ReactMouseEvent, entries: readonly MenuEntry[]) => {
    event.preventDefault();
    event.stopPropagation();
    setState({ x: event.clientX, y: event.clientY, entries });
  }, []);
  const close = useCallback(() => setState(null), []);
  const menu = state ? <ContextMenu x={state.x} y={state.y} entries={state.entries} onClose={close} /> : null;
  return { open, menu };
}

function ContextMenu({ x, y, entries, onClose }: Open & { onClose: () => void }): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ x, y });

  // Keep the whole menu on screen.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setAt({ x: Math.max(4, Math.min(x, window.innerWidth - r.width - 4)), y: Math.max(4, Math.min(y, window.innerHeight - r.height - 4)) });
    el.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
  }, [x, y]);

  useEffect(() => {
    const away = (e: Event): void => {
      if (e.target instanceof Node && ref.current?.contains(e.target)) return;
      onClose();
    };
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const buttons = [...(ref.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])];
      if (buttons.length === 0) return;
      e.preventDefault();
      e.stopPropagation();
      const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const next = e.key === 'ArrowDown' ? (current + 1) % buttons.length : (current - 1 + buttons.length) % buttons.length;
      buttons[next]?.focus();
    };
    window.addEventListener('mousedown', away, true);
    window.addEventListener('contextmenu', away, true);
    window.addEventListener('wheel', onClose, true);
    window.addEventListener('blur', onClose);
    window.addEventListener('resize', onClose);
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('mousedown', away, true);
      window.removeEventListener('contextmenu', away, true);
      window.removeEventListener('wheel', onClose, true);
      window.removeEventListener('blur', onClose);
      window.removeEventListener('resize', onClose);
      window.removeEventListener('keydown', key, true);
    };
  }, [onClose]);

  return (
    <div ref={ref} className="ctx-menu" role="menu" style={{ left: at.x, top: at.y }}>
      {entries.map((entry, i) =>
        entry === 'separator' ? (
          <div key={`s${i}`} className="ctx-sep" role="separator" />
        ) : (
          <button
            key={entry.label}
            type="button"
            role="menuitem"
            className="ctx-item"
            disabled={entry.disabled === true}
            onClick={() => {
              onClose();
              entry.onSelect();
            }}
          >
            <span>{entry.label}</span>
            {entry.hint ? <kbd>{entry.hint}</kbd> : null}
          </button>
        )
      )}
    </div>
  );
}
