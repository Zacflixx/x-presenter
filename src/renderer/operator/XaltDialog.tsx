import { useEffect, useMemo, useState } from 'react';
import type { AppAction } from '../../core/ipc';
import type { AppSnapshot } from '../../core/types';
import type { XaltService } from '../../core/xalt';
import type { XaltLibrarySong, XaltServiceSummary } from '../../core/xaltApi';
import { Modal } from './Modal';

interface XaltDialogProps {
  readonly snapshot: AppSnapshot;
  readonly dispatch: (action: AppAction) => void;
  readonly onClose: () => void;
}

type Tab = 'services' | 'songs' | 'link';

const KEYS = ['C', 'C#', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const MAX_PICKED = 50;
const MAX_SHOWN = 200;

function nice(date: string): string {
  const d = new Date(`${date}T12:00:00`);
  return Number.isNaN(d.getTime()) ? date : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

function todayIso(): string {
  const n = new Date();
  const p = (v: number): string => String(v).padStart(2, '0');
  return `${n.getFullYear()}-${p(n.getMonth() + 1)}-${p(n.getDate())}`;
}

function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [active]);
  return now;
}

function mmss(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Bring setlists and songs in from Xalt (the worship team planner): sign in once, or paste a private link. */
export function XaltDialog({ snapshot, dispatch, onClose }: XaltDialogProps): React.JSX.Element {
  const info = snapshot.xaltConnect;
  const [tab, setTab] = useState<Tab>('services');
  const now = useNow(info.phase === 'waiting');

  return (
    <Modal title="Xalt" onClose={onClose} wide>
      {info.connected ? (
        <div className="row spread">
          <span>
            Signed in as this computer: <strong>{info.deviceName ?? 'this computer'}</strong>
          </span>
          <button type="button" onClick={() => void window.xp.xaltSignOut()}>
            Sign out
          </button>
        </div>
      ) : info.phase === 'waiting' ? (
        <div className="stack center" role="status">
          {info.code ? (
            <>
              <p>
                In the Xalt page that just opened, check this code matches, then press <strong>Allow</strong>.
              </p>
              <p className="xalt-code" aria-label={`Code ${info.code.split('').join(' ')}`}>
                {info.code}
              </p>
              <p className="muted2">
                Waiting for you to allow it{info.expiresAt ? `. The code runs out in ${mmss(info.expiresAt - now)}.` : '.'} If no page opened, go to xaltteams.com and sign in, then open Your profile.
              </p>
            </>
          ) : (
            <p className="muted2">{info.message ?? 'Getting a code from Xalt...'}</p>
          )}
          <button type="button" onClick={() => void window.xp.xaltConnectCancel()}>
            Cancel
          </button>
        </div>
      ) : (
        <div className="stack">
          <p>
            <strong>Sign in with Xalt</strong> to see all your upcoming services and your church&apos;s songs here. You sign in on the Xalt website, so X-Presenter never sees your Xalt password, and it can only read.
          </p>
          <div className="row">
            <button type="button" className="primary" onClick={() => void window.xp.xaltConnectStart()}>
              Sign in with Xalt
            </button>
          </div>
        </div>
      )}

      {info.message && info.phase !== 'waiting' ? (
        <p role="alert" className="scripture-error">
          {info.message}
        </p>
      ) : null}

      {info.connected ? (
        <>
          <div className="bin-tabs" role="tablist" aria-label="What to bring in">
            {(
              [
                ['services', 'Services'],
                ['songs', 'Songs'],
                ['link', 'Or use a link']
              ] as const
            ).map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'bin-tab on' : 'bin-tab'} onClick={() => setTab(id)}>
                {label}
              </button>
            ))}
          </div>
          {tab === 'services' ? <ServicesTab onDone={onClose} /> : null}
          {tab === 'songs' ? <SongsTab /> : null}
          {tab === 'link' ? <LinkSection snapshot={snapshot} dispatch={dispatch} onClose={onClose} /> : null}
        </>
      ) : info.phase !== 'waiting' ? (
        <>
          <h3 className="sub">Or use a link</h3>
          <LinkSection snapshot={snapshot} dispatch={dispatch} onClose={onClose} />
        </>
      ) : null}

      <div className="row end">
        <button type="button" onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  );
}

function ServicesTab({ onDone }: { onDone: () => void }): React.JSX.Element {
  const [services, setServices] = useState<readonly XaltServiceSummary[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const today = useMemo(() => todayIso(), []);

  useEffect(() => {
    let cancelled = false;
    void window.xp.xaltServices().then((r) => {
      if (cancelled) return;
      if (r.ok) {
        setServices(r.value);
        setMessage(r.value.length === 0 ? 'Xalt has no services for you in this period.' : null);
      } else {
        setServices([]);
        setMessage(r.message);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const build = (id: string): void => {
    setBusy(id);
    setMessage(null);
    void window.xp.xaltImportService(id).then((r) => {
      setBusy(null);
      if (r.ok) onDone();
      else setMessage(r.message);
    });
  };

  return (
    <div className="stack">
      <div className="row spread">
        <span className="muted2">Services from 60 days ago to 120 days ahead.</span>
        <button
          type="button"
          className="sm"
          onClick={() => {
            setServices(null);
            setAttempt((a) => a + 1);
          }}
        >
          Refresh
        </button>
      </div>
      {message ? (
        <p role="alert" className="scripture-error">
          {message}
        </p>
      ) : null}
      {services === null ? <p className="muted2">Looking in Xalt...</p> : null}
      {services && services.length > 0 ? (
        <ul className="xalt-list" aria-label="Services in Xalt">
          {services.map((s) => (
            <li key={s.id} className={s.date < today ? 'row spread past' : 'row spread'}>
              <span>
                <strong>{s.title}</strong>{' '}
                <span className="muted2">
                  {nice(s.date)}
                  {s.teamName ? `, ${s.teamName}` : ''}, {s.songCount} {s.songCount === 1 ? 'song' : 'songs'}
                  {s.date < today ? ' (past)' : ''}
                </span>
              </span>
              <button type="button" className="sm primary" disabled={busy !== null} onClick={() => build(s.id)}>
                {busy === s.id ? 'Building...' : 'Import setlist'}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="muted2">
        This makes a service here with the songs and items from Xalt. Importing the same service again rebuilds its setlist instead of making a copy. Songs you already have are kept as they are. Once it is built it works with no internet.
      </p>
    </div>
  );
}

function SongsTab(): React.JSX.Element {
  const [songs, setSongs] = useState<readonly XaltLibrarySong[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<ReadonlyMap<string, string>>(new Map());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void window.xp.xaltSongs().then((r) => {
      if (cancelled) return;
      if (r.ok) setSongs(r.value);
      else {
        setSongs([]);
        setMessage(r.message);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const q = query.trim().toLowerCase();
  const matches = useMemo(
    () => (songs ?? []).filter((s) => q === '' || s.title.toLowerCase().includes(q) || (s.writer ?? '').toLowerCase().includes(q)),
    [songs, q]
  );
  const shown = matches.slice(0, MAX_SHOWN);

  const toggle = (id: string): void =>
    setPicked((p) => {
      const next = new Map(p);
      if (next.has(id)) next.delete(id);
      else if (next.size < MAX_PICKED) next.set(id, '');
      return next;
    });
  const setKey = (id: string, key: string): void => setPicked((p) => new Map(p).set(id, key));

  const add = (toService: boolean): void => {
    setBusy(true);
    setMessage(null);
    setNote(null);
    const items = [...picked].map(([id, key]) => ({ id, key: key === '' ? null : key }));
    void window.xp.xaltAddSongs(items, toService).then((r) => {
      setBusy(false);
      if (r.ok) {
        setNote(r.value);
        setPicked(new Map());
      } else setMessage(r.message);
    });
  };

  return (
    <div className="stack">
      <label className="field">
        <span>Search the church song library</span>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Title or writer" />
      </label>
      {message ? (
        <p role="alert" className="scripture-error">
          {message}
        </p>
      ) : null}
      {note ? <p role="status">{note}</p> : null}
      {songs === null ? <p className="muted2">Looking in Xalt...</p> : null}
      {songs && songs.length === 0 && !message ? <p className="muted2">Xalt has no songs in your church library yet.</p> : null}
      {shown.length > 0 ? (
        <ul className="xalt-list" aria-label="Songs in Xalt">
          {shown.map((s) => {
            const on = picked.has(s.id);
            return (
              <li key={s.id} className="row spread">
                <label className="row grow">
                  <input type="checkbox" checked={on} disabled={!s.hasChart || (!on && picked.size >= MAX_PICKED)} onChange={() => toggle(s.id)} />
                  <span className={s.hasChart ? '' : 'muted2'}>
                    <strong>{s.title}</strong> <span className="muted2">{[s.writer, s.defaultKey ? `key ${s.defaultKey}` : null, s.hasChart ? null : 'no chart in Xalt'].filter(Boolean).join(', ')}</span>
                  </span>
                </label>
                {on ? (
                  <label className="row">
                    <span className="muted2">Key</span>
                    <select value={picked.get(s.id) ?? ''} onChange={(e) => setKey(s.id, e.target.value)} aria-label={`Key for ${s.title}`}>
                      <option value="">{s.defaultKey ? `Song's own (${s.defaultKey})` : "Song's own"}</option>
                      {KEYS.map((k) => (
                        <option key={k} value={k}>
                          {k}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      {matches.length > shown.length ? <p className="muted2">Showing the first {MAX_SHOWN} of {matches.length}. Type in the search box to narrow it down.</p> : null}
      <div className="row wrap">
        <button type="button" disabled={picked.size === 0 || busy} onClick={() => add(false)}>
          Add to library ({picked.size})
        </button>
        <button type="button" className="primary" disabled={picked.size === 0 || busy} onClick={() => add(true)}>
          Add to this service ({picked.size})
        </button>
        <span className="muted2">Up to {MAX_PICKED} at a time. Songs you already have are matched by title and never overwritten.</span>
      </div>
    </div>
  );
}

function LinkSection({ snapshot, dispatch, onClose }: XaltDialogProps): React.JSX.Element {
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
    <div className="stack">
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
        <ul className="xalt-list" aria-label="Services in Xalt">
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
    </div>
  );
}
