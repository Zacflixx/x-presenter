import type { AppAction } from '../../core/ipc';
import type { AppSnapshot } from '../../core/types';
import { QrCode } from '../shared/QrCode';
import { Icon } from './Icons';
import { OutputChip } from './OutputChip';
import { Popover } from './Popover';

interface ToolbarProps {
  readonly snapshot: AppSnapshot;
  readonly dispatch: (action: AppAction) => void;
  readonly onEdit: () => void;
  readonly onReflow: () => void;
  /** Opens the Share tab so a screen or window can be chosen. */
  readonly onChooseShare: () => void;
}

interface Key {
  readonly label: string;
  readonly key: string;
  readonly action: AppAction | null;
  readonly on: boolean;
  readonly hint: string;
}

/** The toolbar under the menu bar: view, blank and logo, the clear group, then screens and the phone. */
export function Toolbar({ snapshot, dispatch, onEdit, onReflow, onChooseShare }: ToolbarProps): React.JSX.Element {
  const { operator, displays, projector, stage, remote, canUndo, canRedo } = snapshot;
  const mode = operator.mode;

  // Clear All takes everything off (text, prop, quick message, music) and keeps the background.
  // Clear Slide only hides the text. Media layers do not exist yet. Props hides the prop, Audio fades out the music.
  const clears: readonly Key[] = [
    { label: 'All', key: 'F1', action: { type: 'clearAll' }, on: false, hint: 'Take everything off: the text, the prop, the quick message and the music. The background stays.' },
    { label: 'Slide', key: 'F2', action: { type: 'clear' }, on: mode === 'clear', hint: 'Hide the text only and keep the background (press again to bring it back)' },
    { label: 'Media', key: 'F3', action: null, on: false, hint: 'Media layers are not available yet' },
    {
      label: 'Props',
      key: 'F4',
      action: snapshot.activePropId ? { type: 'prop/show', id: null } : null,
      on: false,
      hint: snapshot.activePropId ? 'Hide the prop (name bar or logo) that is on screen' : 'No prop is on screen'
    },
    {
      label: 'Audio',
      key: 'F5',
      action: snapshot.audio?.playing ? { type: 'audio/stop' } : null,
      on: false,
      hint: snapshot.audio?.playing ? 'Fade out and stop the music' : 'No music is playing'
    }
  ];

  return (
    <div className="toolbar" role="toolbar" aria-label="Presentation controls">
      <div className="tgroup" role="group" aria-label="View">
        <button type="button" className="tb on" aria-pressed="true" title="Performance view">
          <Icon name="monitor" size={14} /> Show
        </button>
        <button type="button" className="tb" onClick={onEdit} title="Edit the current item (Ctrl+E)">
          <Icon name="edit" size={14} /> Edit
        </button>
        <button type="button" className="tb" disabled={operator.song?.itemKind !== 'song'} onClick={onReflow} title="Choose how many lines go on one slide for this song">
          Reflow
        </button>
      </div>

      <span className="tsep" aria-hidden="true" />
      <div className="tgroup" role="group" aria-label="Screen">
        <button type="button" className={mode === 'blank' ? 'tb on' : 'tb'} aria-pressed={mode === 'blank'} onClick={() => dispatch({ type: 'blank' })}>
          Blank <kbd>B</kbd>
        </button>
        <button type="button" className={mode === 'logo' ? 'tb on' : 'tb'} aria-pressed={mode === 'logo'} onClick={() => dispatch({ type: 'logo' })}>
          Logo <kbd>L</kbd>
        </button>
        <button
          type="button"
          className={mode === 'share' ? 'tb on' : 'tb'}
          aria-pressed={mode === 'share'}
          title={snapshot.share ? 'Show or hide the shared screen' : 'Choose a screen or window to share'}
          onClick={() => (snapshot.share ? dispatch({ type: 'share/toggle' }) : onChooseShare())}
        >
          Share
        </button>
      </div>

      <span className="tsep" aria-hidden="true" />
      <div className="tgroup" role="group" aria-label="Clear">
        <span className="tlabel">Clear</span>
        {clears.map((c) => (
          <button
            key={c.label}
            type="button"
            className={c.on ? 'tb on' : 'tb'}
            aria-pressed={c.action ? c.on : undefined}
            disabled={c.action === null}
            title={c.hint}
            onClick={() => c.action && dispatch(c.action)}
          >
            {c.label} <kbd>{c.key}</kbd>
          </button>
        ))}
      </div>

      <span className="tsep" aria-hidden="true" />
      <div className="tgroup" role="group" aria-label="History">
        <button type="button" className="tb icon" disabled={!canUndo} title="Undo (Ctrl+Z)" aria-label="Undo" onClick={() => dispatch({ type: 'history/undo' })}>
          <Icon name="undo" size={14} />
        </button>
        <button type="button" className="tb icon" disabled={!canRedo} title="Redo (Ctrl+Y)" aria-label="Redo" onClick={() => dispatch({ type: 'history/redo' })}>
          <Icon name="redo" size={14} />
        </button>
      </div>

      <span className="tsep" aria-hidden="true" />
      <button
        type="button"
        className={snapshot.settings.showChords ? 'tb on' : 'tb'}
        aria-pressed={snapshot.settings.showChords}
        title="Show chords above the lyrics on the stage display (the main screen never shows chords)"
        onClick={() => dispatch({ type: 'settings/chords', show: !snapshot.settings.showChords })}
      >
        Chords
      </button>
      <button
        type="button"
        className={snapshot.follow.phase === 'off' ? 'tb' : snapshot.follow.phase === 'error' ? 'tb warn' : 'tb on'}
        aria-pressed={snapshot.follow.phase !== 'off'}
        title={
          snapshot.follow.phase === 'error'
            ? (snapshot.follow.message ?? 'Follow along has stopped.')
            : 'Follow along: listens through the microphone and moves the slides as the words are sung. Blank, Logo and Clear always win, and any key takes over.'
        }
        onClick={() => dispatch({ type: 'follow/set', on: snapshot.follow.phase === 'off' })}
      >
        {snapshot.follow.phase === 'loading' ? 'Follow (loading)' : snapshot.follow.phase === 'error' ? 'Follow (stopped)' : snapshot.follow.phase === 'listening' ? 'Following' : 'Follow'}
      </button>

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
        title="Stage"
        icon="tv"
        displays={displays}
        status={stage}
        avoid={projector.displayId}
        help={{
          open: 'The stage display shows the current slide, the next one, and the clocks, for the band and singers.',
          closed: 'Optional. Put the current and next slide on another screen for the band and singers.'
        }}
      />

      <Popover
        label="Phone remote"
        trigger={({ open, toggle, panelId }) => (
          <button type="button" className="chip" onClick={toggle} aria-expanded={open} aria-controls={panelId}>
            {remote.url ? (
              <span className="mini-qr">
                <QrCode text={remote.url} size={26} label="Phone remote QR code" />
              </span>
            ) : (
              <Icon name="phone" size={16} />
            )}
            <span>Phone remote</span>
          </button>
        )}
      >
        {() =>
          remote.url ? (
            <div className="stack center">
              <QrCode text={remote.url} size={200} label="QR code for the phone remote" />
              <p className="muted2">Point a phone camera at the code. The phone must be on the same Wi-Fi.</p>
              <p className="address" tabIndex={0}>
                {remote.url}
              </p>
              {remote.displayUrl && remote.stageUrl ? (
                <>
                  <h3 className="muted2">Show on another screen</h3>
                  <p className="muted2">
                    Open one of these in any browser on the same Wi-Fi (a TV, tablet or laptop). Click once for full-screen.
                    It copies the projector, so Blank, Logo and Clear apply. Shared screens and music stay on this PC.
                  </p>
                  <p className="muted2">Projector picture</p>
                  <p className="address" tabIndex={0}>
                    {remote.displayUrl}
                  </p>
                  <p className="muted2">Stage screen (band and singers)</p>
                  <p className="address" tabIndex={0}>
                    {remote.stageUrl}
                  </p>
                </>
              ) : null}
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
    </div>
  );
}
