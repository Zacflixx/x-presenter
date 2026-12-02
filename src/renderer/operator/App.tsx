import { useCallback, useEffect, useState } from 'react';
import type { AppAction } from '../../core/ipc';
import type { AppSnapshot, LyricsView } from '../../core/types';
import { FitText } from '../shared/FitText';
import { SongEditor } from './SongEditor';

interface EditorState {
  readonly id: string | null;
  readonly title: string;
  readonly source: string;
}

function useSnapshot(): AppSnapshot | null {
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null);
  useEffect(() => {
    let cancelled = false;
    void window.xp.getSnapshot().then((s) => {
      if (!cancelled) setSnapshot(s);
    });
    const off = window.xp.onSnapshot(setSnapshot);
    return () => {
      cancelled = true;
      off();
    };
  }, []);
  return snapshot;
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable;
}

function Preview({ title, view, empty }: { title: string; view: LyricsView | null; empty: string }): React.JSX.Element {
  return (
    <section className="preview" aria-label={title}>
      <h2>
        {title}
        {view ? <span className="muted"> &middot; {view.sectionLabel} &middot; {view.songTitle}</span> : null}
        {view && view.slideCount > 1 ? (
          <span className="muted"> &middot; slide {view.slideNumber} of {view.slideCount}</span>
        ) : null}
      </h2>
      <div className="screen">
        {view ? <FitText lines={view.lines} maxFontPx={120} /> : <p className="muted">{empty}</p>}
      </div>
    </section>
  );
}

export function App(): React.JSX.Element {
  const snapshot = useSnapshot();
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [selectedDisplay, setSelectedDisplay] = useState<number | null>(null);

  const dispatch = useCallback((action: AppAction) => window.xp.dispatch(action), []);

  // Keyboard control for the operator. Typing in a field or having the editor open turns it off.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (editor || isTypingTarget(e.target) || e.ctrlKey || e.altKey || e.metaKey) return;
      const onButton = e.target instanceof HTMLElement && e.target.tagName === 'BUTTON';
      switch (e.key) {
        case 'ArrowRight':
        case 'ArrowDown':
        case 'PageDown':
          e.preventDefault();
          dispatch({ type: 'next' });
          break;
        case ' ':
          if (!onButton) {
            e.preventDefault();
            dispatch({ type: 'next' });
          }
          break;
        case 'ArrowLeft':
        case 'ArrowUp':
        case 'PageUp':
          e.preventDefault();
          dispatch({ type: 'prev' });
          break;
        case 'b':
        case 'B':
          dispatch({ type: 'blank' });
          break;
        case 'l':
        case 'L':
          dispatch({ type: 'logo' });
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dispatch, editor]);

  if (!snapshot) return <p className="loading">Loading...</p>;

  const { operator, songs, displays, projector, remote } = snapshot;
  const defaultDisplay = projector.displayId ?? displays.find((d) => !d.primary)?.id ?? displays[0]?.id ?? null;
  const chosenDisplay = selectedDisplay !== null && displays.some((d) => d.id === selectedDisplay) ? selectedDisplay : defaultDisplay;
  const chosen = displays.find((d) => d.id === chosenDisplay) ?? null;

  const openEditor = (id: string | null): void => {
    if (id === null) {
      setEditor({ id: null, title: '', source: '' });
      return;
    }
    void window.xp.getSong(id).then((song) => {
      if (song) setEditor({ id: song.id, title: song.title, source: song.source });
    });
  };

  const openProjector = (): void => {
    if (!chosen) return;
    if (chosen.primary && displays.length > 1) {
      if (!window.confirm('That is your main screen, so the projector will cover this window. Open it anyway?')) return;
    }
    window.xp.openProjector(chosen.id);
  };

  const modeText =
    operator.mode === 'blank' ? 'Screen is BLANK' : operator.mode === 'logo' ? 'Screen shows the WELCOME slide' : 'Screen is LIVE';

  return (
    <div className="app">
      <header className="topbar">
        <h1>X-Presenter</h1>
        <span className={`badge ${operator.mode}`} role="status">
          {modeText}
        </span>
        <span className="spacer" />
        {snapshot.notice ? (
          <span className="notice" role="alert">
            {snapshot.notice}
          </span>
        ) : null}
      </header>

      <main className="columns">
        {/* ---- Library ---- */}
        <section className="panel" aria-labelledby="library-heading">
          <h2 id="library-heading">Songs</h2>
          <div className="row">
            <button type="button" onClick={() => openEditor(null)}>
              New / paste song
            </button>
            <button type="button" onClick={() => void window.xp.importFiles()}>
              Import files
            </button>
          </div>
          <ul className="list">
            {songs.length === 0 ? <li className="muted">No songs yet. Paste or import some.</li> : null}
            {songs.map((song) => (
              <li key={song.id} className="list-item">
                <span className="grow">
                  {song.title}
                  <span className="muted"> &middot; {song.sectionCount} sections</span>
                </span>
                <button type="button" onClick={() => dispatch({ type: 'setlist/add', songId: song.id })} aria-label={`Add ${song.title} to the setlist`}>
                  Add
                </button>
                <button type="button" onClick={() => openEditor(song.id)} aria-label={`Edit ${song.title}`}>
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm(`Delete "${song.title}" from the library?`)) dispatch({ type: 'song/delete', id: song.id });
                  }}
                  aria-label={`Delete ${song.title}`}
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        </section>

        {/* ---- Setlist ---- */}
        <section className="panel" aria-labelledby="setlist-heading">
          <div className="row">
            <h2 id="setlist-heading" className="grow">
              Setlist
            </h2>
            {operator.outline.length > 0 ? (
              <button type="button" onClick={() => dispatch({ type: 'setlist/clear' })}>
                Clear
              </button>
            ) : null}
          </div>
          <ol className="list setlist">
            {operator.outline.length === 0 ? <li className="muted">Add songs from the library.</li> : null}
            {operator.outline.map((item, index) => (
              <li key={item.itemId} className={`set-item${item.active ? ' active' : ''}`}>
                <div className="row">
                  <strong className="grow">
                    {index + 1}. {item.title}
                  </strong>
                  <button type="button" disabled={index === 0} onClick={() => dispatch({ type: 'setlist/move', itemId: item.itemId, delta: -1 })} aria-label={`Move ${item.title} up`}>
                    Up
                  </button>
                  <button type="button" disabled={index === operator.outline.length - 1} onClick={() => dispatch({ type: 'setlist/move', itemId: item.itemId, delta: 1 })} aria-label={`Move ${item.title} down`}>
                    Down
                  </button>
                  <button type="button" onClick={() => dispatch({ type: 'setlist/remove', itemId: item.itemId })} aria-label={`Remove ${item.title} from the setlist`}>
                    Remove
                  </button>
                </div>
                <div className="chips">
                  {item.sections.map((section) => (
                    <button
                      key={section.index}
                      type="button"
                      className={`chip${section.active ? ' active' : ''}`}
                      aria-pressed={section.active}
                      onClick={() => dispatch({ type: 'jump', itemIndex: item.itemIndex, sectionIndex: section.index })}
                    >
                      {section.label}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* ---- Live ---- */}
        <section className="panel live" aria-labelledby="live-heading">
          <h2 id="live-heading" className="visually-hidden">
            Live control
          </h2>
          <Preview title="Now showing" view={operator.current} empty="Nothing selected. Add a song to the setlist." />
          <Preview title="Next" view={operator.next} empty="End of the setlist." />
          <div className="controls">
            <button type="button" className="big" onClick={() => dispatch({ type: 'prev' })}>
              Previous <kbd>&larr;</kbd>
            </button>
            <button type="button" className="big primary" onClick={() => dispatch({ type: 'next' })}>
              Next <kbd>&rarr;</kbd>
            </button>
            <button type="button" className={operator.mode === 'blank' ? 'on' : ''} aria-pressed={operator.mode === 'blank'} onClick={() => dispatch({ type: 'blank' })}>
              Blank <kbd>B</kbd>
            </button>
            <button type="button" className={operator.mode === 'logo' ? 'on' : ''} aria-pressed={operator.mode === 'logo'} onClick={() => dispatch({ type: 'logo' })}>
              Welcome slide <kbd>L</kbd>
            </button>
          </div>

          <div className="box">
            <h3>Projector</h3>
            <div className="row">
              <label htmlFor="display-select" className="visually-hidden">
                Projector screen
              </label>
              <select id="display-select" value={chosenDisplay ?? ''} onChange={(e) => setSelectedDisplay(Number(e.target.value))}>
                {displays.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>
              {projector.open ? (
                <button type="button" onClick={() => window.xp.closeProjector()}>
                  Close projector
                </button>
              ) : (
                <button type="button" className="primary" onClick={openProjector} disabled={!chosen}>
                  Open projector
                </button>
              )}
            </div>
            <p className="muted" role="status">
              {projector.open
                ? 'Projector is open.'
                : projector.waitingForScreen
                  ? 'Waiting for the projector screen to be plugged back in. It will open by itself.'
                  : displays.length < 2
                    ? 'Only one screen found. Connect the projector, then choose it here.'
                    : 'Projector is closed.'}
            </p>
          </div>

          <div className="box">
            <h3>Phone remote</h3>
            {remote.url ? (
              <>
                <p>On the same Wi-Fi, open this address on a phone:</p>
                <p className="address" tabIndex={0}>
                  {remote.url}
                </p>
              </>
            ) : (
              <p className="muted">
                {remote.running ? 'Not on a network yet. Connect to Wi-Fi and the address will appear.' : 'The phone remote is not running.'}
              </p>
            )}
          </div>
        </section>
      </main>

      {editor ? (
        <SongEditor
          initial={editor}
          onCancel={() => setEditor(null)}
          onSave={(id, title, source) => {
            dispatch({ type: 'song/save', id, title, source });
            setEditor(null);
          }}
        />
      ) : null}
    </div>
  );
}
