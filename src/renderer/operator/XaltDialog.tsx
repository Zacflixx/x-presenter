import { useState } from 'react';
import type { AppAction } from '../../core/ipc';
import type { AppSnapshot } from '../../core/types';
import type { XaltService } from '../../core/xalt';
import { Modal } from './Modal';

interface XaltDialogProps {
  readonly snapshot: AppSnapshot;
  readonly dispatch: (action: AppAction) => void;
  readonly onClose: () => void;
}

function nice(date: string): string {
  const d = new Date(`${date}T12:00:00`);
  return Number.isNaN(d.getTime()) ? date : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** Bring a setlist in from Xalt (the worship team planner) using the private link made there. */
export function XaltDialog({ snapshot, dispatch, onClose }: XaltDialogProps): React.JSX.Element {
  const linked = snapshot.settings.xaltLink;
  const [link, setLink] = useState('');
  const [services, setServices] = useState<readonly XaltService[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const fetchNow = (): void => {
    setBusy(true);
    setMessage(null);
    void window.xp.fetchXalt().then((r) => {
      setBusy(false);
      if (r.ok) {
        setServices(r.feed.services);
        if (r.feed.services.length === 0) setMessage('Xalt has no upcoming services with a setlist for you.');
      } else {
        setServices(null);
        setMessage(r.message);
      }
    });
  };

  const save = (): void => {
    dispatch({ type: 'xalt/link', link });
    setLink('');
    // The link is saved by the main process; give it a moment, then fetch.
    window.setTimeout(fetchNow, 150);
  };

  return (
    <Modal title="Xalt setlist" onClose={onClose} wide>
      {linked === null ? (
        <>
          <p>
            In Xalt, open your profile and make an <strong>X-Presenter link</strong>, then paste it here. It is private to you: anyone with the link can read your setlists, so do not share it.
          </p>
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <label className="grow field">
              <span>Link from Xalt</span>
              <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://..." autoComplete="off" spellCheck={false} />
            </label>
            <button type="submit" className="primary" disabled={link.trim() === ''}>
              Save and fetch
            </button>
          </form>
        </>
      ) : (
        <div className="row spread">
          <span>
            Linked: <code>{linked}</code>
          </span>
          <span className="row">
            <button type="button" className="primary" disabled={busy} onClick={fetchNow}>
              {busy ? 'Fetching...' : services ? 'Fetch again' : 'Fetch setlists'}
            </button>
            <button
              type="button"
              onClick={() => {
                dispatch({ type: 'xalt/link', link: null });
                setServices(null);
                setMessage(null);
              }}
            >
              Forget link
            </button>
          </span>
        </div>
      )}

      {message ? (
        <p role="alert" className="scripture-error">
          {message}
        </p>
      ) : null}

      {services && services.length > 0 ? (
        <ul className="bin-items" aria-label="Services in Xalt">
          {services.map((s) => {
            const songs = s.entries.filter((e) => e.kind === 'song').length;
            return (
              <li key={s.id} className="row spread">
                <span>
                  <strong>{s.title}</strong> <span className="muted2">{nice(s.date)}{s.teamName ? `, ${s.teamName}` : ''}, {songs} {songs === 1 ? 'song' : 'songs'}</span>
                </span>
                <button
                  type="button"
                  className="sm primary"
                  onClick={() => {
                    dispatch({ type: 'xalt/import', service: s });
                    onClose();
                  }}
                >
                  Open in X-Presenter
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}

      <p className="muted2">
        This makes a service here with the songs and items from Xalt. Fetching again for the same service and date rebuilds its setlist. Songs you already have are kept as they are. Once it is built it works with no internet.
      </p>
      <div className="row end">
        <button type="button" onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  );
}
