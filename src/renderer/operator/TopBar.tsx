import type { AppAction } from '../../core/ipc';
import type { AppSnapshot, DisplayMode } from '../../core/types';
import { QrCode } from '../shared/QrCode';
import { Icon } from './Icons';
import { OutputChip } from './OutputChip';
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
  const { operator, displays, projector, stage, remote } = snapshot;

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

      <OutputChip
        name="projector"
        title="Projector"
        icon="monitor"
        displays={displays}
        status={projector}
        help={{ open: 'The projector is open and your choice is remembered.', closed: 'Choose the projector screen and press Open.' }}
      />
      <OutputChip
        name="stage"
        title="Stage display"
        icon="tv"
        displays={displays}
        status={stage}
        avoid={projector.displayId}
        help={{
          open: 'The stage display shows the current slide and the next one, large, for the band and singers.',
          closed: 'Optional. Put the current and next slide on another screen for the band and singers.'
        }}
      />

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
