import { useMemo, useState } from 'react';
import type { AppAction } from '../../core/ipc';
import type { SongSummary } from '../../core/types';
import { SHORTCUTS } from './StatusBar';
import { Modal } from './Modal';

export function ShortcutsDialog({ onClose }: { onClose: () => void }): React.JSX.Element {
  return (
    <Modal title="Keyboard shortcuts" onClose={onClose}>
      <table className="shortcuts">
        <tbody>
          {SHORTCUTS.map((s) => (
            <tr key={s.action}>
              <th scope="row">
                {s.keys.map((k) => (
                  <kbd key={k}>{k}</kbd>
                ))}
              </th>
              <td>{s.action}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted2">Shortcuts are switched off while you type in a field or a dialog is open.</p>
    </Modal>
  );
}

interface LibraryDialogProps {
  readonly songs: readonly SongSummary[];
  readonly dispatch: (action: AppAction) => void;
  readonly onNew: () => void;
  readonly onEdit: (id: string) => void;
  readonly onClose: () => void;
}

export function LibraryDialog({ songs, dispatch, onNew, onEdit, onClose }: LibraryDialogProps): React.JSX.Element {
  const [query, setQuery] = useState('');
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q === '' ? songs : songs.filter((s) => s.title.toLowerCase().includes(q) || (s.author ?? '').toLowerCase().includes(q));
  }, [query, songs]);

  return (
    <Modal title="Song library" onClose={onClose} wide>
      <div className="row">
        <input
          className="grow"
          type="search"
          value={query}
          placeholder="Search the library"
          aria-label="Search the library"
          onChange={(e) => setQuery(e.target.value)}
        />
        <button type="button" onClick={onNew}>
          New / paste song
        </button>
        <button type="button" onClick={() => void window.xp.importFiles()}>
          Import files
        </button>
      </div>
      <ul className="library">
        {shown.length === 0 ? (
          <li className="muted2 pad">{songs.length === 0 ? 'No songs yet. Paste or import some.' : 'No songs match.'}</li>
        ) : null}
        {shown.map((s) => (
          <li key={s.id} className="library-item">
            <span className="grow">
              <strong>{s.title}</strong>
              <span className="muted2">
                {' '}
                &middot; {s.sectionCount} sections{s.author ? ` · ${s.author}` : ''}
              </span>
            </span>
            <button type="button" onClick={() => dispatch({ type: 'setlist/add', songId: s.id })} aria-label={`Add ${s.title} to the service`}>
              Add to service
            </button>
            <button type="button" onClick={() => onEdit(s.id)} aria-label={`Edit ${s.title}`}>
              Edit
            </button>
            <button
              type="button"
              onClick={() => {
                if (window.confirm(`Delete "${s.title}" from the library?`)) dispatch({ type: 'song/delete', id: s.id });
              }}
              aria-label={`Delete ${s.title}`}
            >
              Delete
            </button>
          </li>
        ))}
      </ul>
      <p className="muted2">
        Songs are saved on this computer only. Plain lyrics and ChordPro both work; put a heading such as Verse 1 or
        Chorus on its own line.
      </p>
    </Modal>
  );
}

