import { useState } from 'react';
import type { AppAction } from '../../core/ipc';
import type { AppSnapshot, DisplayMode } from '../../core/types';
import { QrCode } from '../shared/QrCode';
import { Icon } from './Icons';
import { Popover } from './Popover';

interface TopBarProps {
  readonly snapshot: AppSnapshot;
  readonly dispatch: (action: AppAction) => void;
}

const MODES: ReadonlyArray<{ id: DisplayMode; label: string; key: string }> = [
  { id: 'live', label: 'Live', key: 'F1' },
  { id: 'blank', label: 'Blank', key: 'F2' },
  { id: 'logo', label: 'Logo', key: 'F3' },
  { id: 'clear', label: 'Clear', key: 'F4' }
];

export function TopBar({ snapshot, dispatch }: TopBarProps): React.JSX.Element {
  const { operator, displays, projector, remote } = snapshot;
  const [picked, setPicked] = useState<number | null>(null);

  const defaultId = projector.displayId ?? displays.find((d) => !d.primary)?.id ?? displays[0]?.id ?? null;
  const chosenId = picked !== null && displays.some((d) => d.id === picked) ? picked : defaultId;
  const chosen = displays.find((d) => d.id === chosenId) ?? null;

  const statusText = projector.open
    ? projector.waitingForScreen
      ? 'Screen not found · in a window'
      : 'Connected'
    : 'Not open';
  const statusClass = projector.open && !projector.waitingForScreen ? 'ok' : projector.open ? 'warn' : 'idle';

  const openProjector = (): void => {
    if (!chosen) return;
    if (chosen.primary && displays.length > 1) {
      if (!window.confirm('That is your main screen, so the projector will cover this window. Open it anyway?')) return;
    }
    window.xp.openProjector(chosen.id);
  };

  return (
    <header className="topbar">
      <div className="brand">
        <span className="mark" aria-hidden="true">
          X
        </span>
        <div>
          <div className="wordmark">X-Presenter</div>
          <div className="caption">OPERATOR</div>
        </div>
      </div>

      <div className="segmented" role="group" aria-label="What the screen shows">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            className={operator.mode === m.id ? 'seg on' : 'seg'}
            aria-pressed={operator.mode === m.id}
            onClick={() => dispatch({ type: m.id })}
          >
            {m.id === 'live' ? <span className="dot" aria-hidden="true" /> : null}
            {m.label}
            <kbd>{m.key}</kbd>
          </button>
        ))}
      </div>

      <span className="spacer" />
      {snapshot.notice ? (
        <span className="notice" role="alert">
          {snapshot.notice}
        </span>
      ) : null}

      <Popover
        label="Projector screen"
        trigger={({ open, toggle, panelId }) => (
          <button type="button" className="chip-button" onClick={toggle} aria-expanded={open} aria-controls={panelId}>
            <Icon name="monitor" />
            <span className="chip-text">
              <strong>{chosen ? `Display ${displays.findIndex((d) => d.id === chosen.id) + 1} · ${chosen.name}` : 'No screen'}</strong>
              <span className="muted2">
                <span className={`status-dot ${statusClass}`} aria-hidden="true" />
                {chosen ? `${chosen.width}×${chosen.height} · ${statusText}` : statusText}
              </span>
            </span>
          </button>
        )}
      >
        {(close) => (
          <div className="stack">
            <label className="field">
              <span>Projector screen</span>
              <select value={chosenId ?? ''} onChange={(e) => setPicked(Number(e.target.value))}>
                {displays.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="row">
              {projector.open ? (
                <button
                  type="button"
                  onClick={() => {
                    window.xp.closeProjector();
                    close();
                  }}
                >
                  Close projector
                </button>
              ) : (
                <button
                  type="button"
                  className="primary"
                  disabled={!chosen}
                  onClick={() => {
                    openProjector();
                    close();
                  }}
                >
                  Open projector
                </button>
              )}
            </div>
            <p className="muted2" role="status">
              {projector.open && projector.waitingForScreen
                ? 'The chosen screen is not connected, so the projector is in a normal window. It moves back by itself when the screen returns.'
                : projector.open
                  ? 'The projector is open and your choice is remembered.'
                  : displays.length < 2
                    ? 'Only one screen found. Connect the projector, then choose it here.'
                    : 'Choose the projector screen and press Open.'}
            </p>
          </div>
        )}
      </Popover>

      <Popover
        label="Phone remote"
        trigger={({ open, toggle, panelId }) => (
          <button type="button" className="chip-button" onClick={toggle} aria-expanded={open} aria-controls={panelId}>
            {remote.url ? (
              <span className="mini-qr">
                <QrCode text={remote.url} size={40} label="Phone remote QR code" />
              </span>
            ) : (
              <Icon name="phone" />
            )}
            <span className="chip-text">
              <strong>Phone remote</strong>
              <span className="muted2">{remote.url ? 'Scan to control' : remote.running ? 'No network yet' : 'Not running'}</span>
            </span>
          </button>
        )}
      >
        {() =>
          remote.url ? (
            <div className="stack center">
              <QrCode text={remote.url} size={220} label="QR code for the phone remote" />
              <p className="muted2">Point a phone camera at the code. The phone must be on the same Wi-Fi.</p>
              <p className="address" tabIndex={0}>
                {remote.url}
              </p>
            </div>
          ) : (
            <p className="muted2">
              {remote.running
                ? 'Not on a network yet. Connect to Wi-Fi and the code will appear.'
                : 'The phone remote could not start. Everything else still works.'}
            </p>
          )
        }
      </Popover>
    </header>
  );
}
