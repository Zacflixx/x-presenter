import { useEffect, useId, useRef, useState } from 'react';

interface PopoverProps {
  readonly label: string;
  readonly trigger: (props: { open: boolean; toggle: () => void; panelId: string }) => React.ReactNode;
  readonly children: (close: () => void) => React.ReactNode;
}

/** A small panel under a button. Closes on Escape or a click outside. */
export function Popover({ label, trigger, children }: PopoverProps): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent): void => {
      if (wrapRef.current && e.target instanceof Node && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="popover-wrap" ref={wrapRef}>
      {trigger({ open, toggle: () => setOpen((o) => !o), panelId })}
      {open ? (
        <div className="popover" id={panelId} role="dialog" aria-label={label}>
          {children(() => setOpen(false))}
        </div>
      ) : null}
    </div>
  );
}
