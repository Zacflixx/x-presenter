import { useState } from 'react';
import type { OutputName } from '../../core/ipc';
import type { DisplayInfo, ProjectorStatus } from '../../core/types';
import { Icon } from './Icons';
import type { IconName } from './Icons';
import { Popover } from './Popover';

interface OutputChipProps {
  readonly name: OutputName;
  readonly title: string;
  readonly icon: IconName;
  readonly displays: readonly DisplayInfo[];
  readonly status: ProjectorStatus;
  readonly help: { readonly open: string; readonly closed: string };
  /** Pick a different default screen than "the first one that is not the main screen". */
  readonly avoid?: number | null;
}

/** A button in the top bar that opens a small panel to choose a screen and open or close an output window. */
export function OutputChip({ name, title, icon, displays, status, help, avoid = null }: OutputChipProps): React.JSX.Element {
  const [picked, setPicked] = useState<number | null>(null);

  const fallback =
    displays.find((d) => !d.primary && d.id !== avoid)?.id ?? displays.find((d) => !d.primary)?.id ?? displays[0]?.id ?? null;
  const defaultId = status.displayId ?? fallback;
  const chosenId = picked !== null && displays.some((d) => d.id === picked) ? picked : defaultId;
  const chosen = displays.find((d) => d.id === chosenId) ?? null;
  const index = chosen ? displays.findIndex((d) => d.id === chosen.id) + 1 : 0;

  const statusText = status.open ? (status.waitingForScreen ? 'In a window' : 'Connected') : 'Closed';
  const statusClass = status.open && !status.waitingForScreen ? 'ok' : status.open ? 'warn' : 'idle';

  const open = (): void => {
    if (!chosen) return;
    if (chosen.primary && displays.length > 1) {
      if (!window.confirm(`That is your main screen, so the ${title.toLowerCase()} will cover this window. Open it anyway?`)) return;
    }
    window.xp.openOutput(name, chosen.id);
  };

  return (
    <Popover
      label={title}
      trigger={({ open: isOpen, toggle, panelId }) => (
        <button type="button" className="chip" onClick={toggle} aria-expanded={isOpen} aria-controls={panelId}>
          <Icon name={icon} size={16} />
          <span>
            {name === 'projector'
              ? chosen
                ? `Display ${index} · ${chosen.width}×${chosen.height}`
                : 'No screen'
              : title}
          </span>
          <span className={`status-dot ${statusClass}`} aria-hidden="true" />
          <span className={`status-text ${statusClass}`}>{statusText}</span>
        </button>
      )}
    >
      {(close) => (
        <div className="stack">
          <label className="field">
            <span>{title} screen</span>
            <select value={chosenId ?? ''} onChange={(e) => setPicked(Number(e.target.value))}>
              {displays.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>
          <div className="row">
            {status.open && !status.waitingForScreen ? (
              <button type="button" onClick={() => window.xp.setOutputFullscreen(name, !status.fullscreen)}>
                {status.fullscreen ? 'Exit full-screen' : 'Go full-screen'}
              </button>
            ) : null}
            {status.open ? (
              <button
                type="button"
                onClick={() => {
                  window.xp.closeOutput(name);
                  close();
                }}
              >
                Close {title.toLowerCase()}
              </button>
            ) : (
              <button
                type="button"
                className="primary"
                disabled={!chosen}
                onClick={() => {
                  open();
                  close();
                }}
              >
                Open {title.toLowerCase()}
              </button>
            )}
          </div>
          <p className="muted2" role="status">
            {status.open && !status.fullscreen && !status.waitingForScreen
              ? 'In a window so you can reach the desktop. Press Go full-screen to put it back on the screen.'
              : status.open && status.waitingForScreen
              ? 'The chosen screen is not connected, so this is in a normal window. It moves back by itself when the screen returns.'
              : status.open
                ? help.open
                : displays.length < 2
                  ? 'Only one screen found. Connect another screen, then choose it here.'
                  : help.closed}
          </p>
        </div>
      )}
    </Popover>
  );
}
