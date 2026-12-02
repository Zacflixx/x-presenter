import { useState } from 'react';
import type { AppAction } from '../../core/ipc';
import type { ServiceSummary } from '../../core/types';
import { Modal } from './Modal';

interface ServicesDialogProps {
  readonly services: readonly ServiceSummary[];
  readonly currentId: string;
  readonly dispatch: (action: AppAction) => void;
  readonly onClose: () => void;
}

function todayIso(): string {
  const d = new Date();
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function prettyDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

/** All saved services, newest first. Everything is kept on this computer. */
export function ServicesDialog({ services, currentId, dispatch, onClose }: ServicesDialogProps): React.JSX.Element {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(todayIso());

  return (
    <Modal title="Services" onClose={onClose} wide>
      <form
        className="row wrap"
        onSubmit={(e) => {
          e.preventDefault();
          dispatch({ type: 'service/new', title: title.trim() || 'Sunday Service', date });
          setTitle('');
          onClose();
        }}
      >
        <label className="field grow">
          <span>New service name</span>
          <input value={title} placeholder="Sunday Service" maxLength={80} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="field">
          <span>Date</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </label>
        <button type="submit" className="primary">
          Create and open
        </button>
      </form>

      <ul className="library">
        {services.map((s) => (
          <li key={s.id} className={s.id === currentId ? 'library-item current' : 'library-item'}>
            <span className="grow">
              <input
                key={`${s.id}-${s.title}`}
                className="inline-input"
                defaultValue={s.title}
                maxLength={80}
                aria-label={`Name of the service on ${prettyDate(s.date)}`}
                onBlur={(e) => {
                  if (e.target.value.trim() !== '' && e.target.value !== s.title) {
                    dispatch({ type: 'service/rename', id: s.id, title: e.target.value });
                  }
                }}
              />
              <span className="muted2">
                {' '}
                {s.itemCount} {s.itemCount === 1 ? 'item' : 'items'}
                {s.id === currentId ? ' · open now' : ''}
              </span>
            </span>
            <input
              key={`${s.id}-${s.date}`}
              type="date"
              defaultValue={s.date}
              aria-label={`Date of ${s.title}`}
              onBlur={(e) => {
                if (e.target.value !== '' && e.target.value !== s.date) dispatch({ type: 'service/date', id: s.id, date: e.target.value });
              }}
            />
            <button
              type="button"
              disabled={s.id === currentId}
              onClick={() => {
                dispatch({ type: 'service/open', id: s.id });
                onClose();
              }}
              aria-label={`Open ${s.title}`}
            >
              Open
            </button>
            <button type="button" onClick={() => dispatch({ type: 'service/duplicate', id: s.id })} aria-label={`Duplicate ${s.title}`}>
              Duplicate
            </button>
            <button
              type="button"
              disabled={services.length <= 1}
              onClick={() => {
                if (window.confirm(`Delete the service "${s.title}"? The songs stay in the library.`)) {
                  dispatch({ type: 'service/delete', id: s.id });
                }
              }}
              aria-label={`Delete ${s.title}`}
            >
              Delete
            </button>
          </li>
        ))}
      </ul>
      <p className="muted2">Songs are shared between services. Each service keeps its own order, notes and place.</p>
    </Modal>
  );
}
