import { useMemo, useState } from 'react';
import type { RefObject } from 'react';
import type { AppAction } from '../../core/ipc';
import { BUILT_IN_BACKGROUNDS } from '../../core/style';
import type { AppSnapshot, ItemDraft, ItemKind } from '../../core/types';
import { useContextMenu } from '../shared/ContextMenu';
import { Icon } from './Icons';
import type { IconName } from './Icons';

interface BrowserPanelProps {
  readonly snapshot: AppSnapshot;
  readonly dispatch: (action: AppAction) => void;
  readonly searchRef: RefObject<HTMLInputElement | null>;
  readonly onAddItem: (draft: ItemDraft) => void;
  readonly onEditSong: (songId: string) => void;
  readonly onEditItem: (itemId: string) => void;
  readonly onOpenLibrary: () => void;
  readonly onOpenServices: () => void;
  readonly onShowBackgrounds: () => void;
  readonly onOpenScripture: () => void;
  readonly onOpenXalt: () => void;
}

const KIND_ICON: Record<ItemKind, IconName> = {
  song: 'note',
  notice: 'bell',
  reading: 'book',
  welcome: 'home',
  closing: 'heart',
  countdown: 'clock',
  slides: 'image',
  header: 'folder'
};

function prettyDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function Folder({
  label,
  count,
  open,
  onToggle,
  children
}: {
  label: string;
  count?: number | string;
  open: boolean;
  onToggle: () => void;
  children?: React.ReactNode;
}): React.JSX.Element {
  return (
    <li role="none">
      <button type="button" className="trow folder" aria-expanded={open} onClick={onToggle}>
        <Icon name={open ? 'down' : 'right'} size={12} />
        <Icon name="folder" size={14} />
        <span className="grow">{label}</span>
        {count !== undefined ? <span className="count">{count}</span> : null}
      </button>
      {open ? <ul className="tree-children">{children}</ul> : null}
    </li>
  );
}

/** The left Browser: quick search, the Library tree, and the Playlists (services) tree. */
export function BrowserPanel({
  snapshot,
  dispatch,
  searchRef,
  onAddItem,
  onEditSong,
  onEditItem,
  onOpenLibrary,
  onOpenServices,
  onShowBackgrounds,
  onOpenScripture,
  onOpenXalt
}: BrowserPanelProps): React.JSX.Element {
  const { operator, songs, services, currentServiceId, serviceTitle } = snapshot;
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<Record<string, boolean>>({ songs: true, playlist: true, [currentServiceId]: true });
  const ctx = useContextMenu();
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const toggle = (key: string): void => setOpen((o) => ({ ...o, [key]: !o[key] }));

  const q = query.trim().toLowerCase();
  const shownSongs = useMemo(
    () => (q === '' ? songs : songs.filter((s) => s.title.toLowerCase().includes(q) || (s.author ?? '').toLowerCase().includes(q))),
    [q, songs]
  );
  const count = operator.outline.length;

  const addSong = (songId: string): void => dispatch({ type: 'setlist/add', songId });
  const move = (itemId: string, index: number, delta: -1 | 1): void => {
    const to = index + delta;
    if (to >= 0 && to < count) dispatch({ type: 'setlist/reorder', itemId, toIndex: to });
  };

  const others = services.filter((s) => s.id !== currentServiceId);

  return (
    <aside className="browser" aria-label="Browser">
      {ctx.menu}
      <div className="panel-head">BROWSER</div>
      <div className="search">
        <Icon name="search" size={14} />
        <input
          ref={searchRef}
          type="search"
          value={query}
          placeholder="Search songs..."
          aria-label="Search songs"
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              setQuery('');
              e.currentTarget.blur();
            } else if (e.key === 'Enter' && shownSongs[0] && q !== '') {
              addSong(shownSongs[0].id);
              setQuery('');
            }
          }}
        />
        <kbd>Ctrl K</kbd>
      </div>

      <div className="tree-scroll">
        <div className="panel-head sub">LIBRARY</div>
        <ul className="tree" role="tree" aria-label="Library">
          <Folder label="Songs" count={songs.length} open={open.songs === true || q !== ''} onToggle={() => toggle('songs')}>
            {shownSongs.length === 0 ? <li className="trow muted2 static">{songs.length === 0 ? 'No songs yet' : 'No songs match'}</li> : null}
            {shownSongs.map((s) => (
              <li
                key={s.id}
                className="trow leaf"
                onDoubleClick={() => addSong(s.id)}
                onContextMenu={(e) =>
                  ctx.open(e, [
                    { label: 'Add to the service', hint: 'Double-click', onSelect: () => addSong(s.id) },
                    { label: 'Edit song...', onSelect: () => onEditSong(s.id) },
                    'separator',
                    { label: 'Manage songs...', onSelect: onOpenLibrary }
                  ])
                }
              >
                <Icon name="note" size={14} />
                <span className="grow" title="Double-click to add to the service">
                  {s.title}
                </span>
                <span className="row-tools">
                  <button type="button" className="mini" aria-label={`Add ${s.title} to the service`} title="Add to the service" onClick={() => addSong(s.id)}>
                    <Icon name="plus" size={13} />
                  </button>
                  <button type="button" className="mini" aria-label={`Edit ${s.title}`} title="Edit song" onClick={() => onEditSong(s.id)}>
                    <Icon name="edit" size={13} />
                  </button>
                </span>
              </li>
            ))}
            <li className="trow leaf">
              <button type="button" className="linkish" onClick={onOpenLibrary}>
                Manage songs...
              </button>
            </li>
          </Folder>

          <li role="none">
            <button type="button" className="trow folder" onClick={onOpenScripture} title="Find a Bible passage and add it as a reading">
              <Icon name="right" size={12} />
              <Icon name="book" size={14} />
              <span className="grow">Scripture</span>
              <span className="count">WEB</span>
            </button>
          </li>
          <li role="none">
            <button type="button" className="trow folder" onClick={onOpenXalt} title="Bring setlists and songs in from Xalt">
              <Icon name="right" size={12} />
              <Icon name="note" size={14} />
              <span className="grow">Xalt setlist</span>
              <span className="count">{snapshot.xaltConnect.connected ? 'signed in' : snapshot.settings.xaltLink ? 'linked' : 'set up'}</span>
            </button>
          </li>
          <Folder label="Announcements" open={open.announcements === true} onToggle={() => toggle('announcements')}>
            {(
              [
                ['Notice...', { kind: 'notice', title: '', body: '' }, 'bell'],
                ['Reading...', { kind: 'reading', reference: '', text: '' }, 'book'],
                ['Welcome slide', { kind: 'welcome' }, 'home'],
                ['Closing blessing...', { kind: 'closing', text: '' }, 'heart'],
                ['Header...', { kind: 'header', title: '' }, 'folder']
              ] as ReadonlyArray<readonly [string, ItemDraft, IconName]>
            ).map(([label, draft, icon]) => (
              <li key={label} className="trow leaf">
                <button type="button" className="linkish" onClick={() => onAddItem(draft)}>
                  <Icon name={icon} size={14} /> New {label.toLowerCase()}
                </button>
              </li>
            ))}
            <li className="trow leaf">
              <button type="button" className="linkish" onClick={() => void window.xp.importSlides()} title="A PowerPoint (.pptx) or PDF file, or pictures exported from Canva, Google Slides or anything else">
                <Icon name="image" size={14} /> Import slides (PowerPoint, PDF, pictures)...
              </button>
            </li>
          </Folder>

          <li role="none">
            <button type="button" className="trow folder" onClick={onShowBackgrounds}>
              <Icon name="right" size={12} />
              <Icon name="folder" size={14} />
              <span className="grow">Backgrounds</span>
              <span className="count">{snapshot.settings.media.length + BUILT_IN_BACKGROUNDS.length}</span>
            </button>
          </li>

          <Folder label="Countdowns" open={open.countdowns === true} onToggle={() => toggle('countdowns')}>
            <li className="trow leaf">
              <button type="button" className="linkish" onClick={() => onAddItem({ kind: 'countdown', title: 'Service begins shortly', minutes: 5 })}>
                <Icon name="clock" size={14} /> New countdown...
              </button>
            </li>
          </Folder>
        </ul>

        <div className="panel-head sub">PLAYLISTS</div>
        <ul className="tree" role="tree" aria-label="Playlists">
          <Folder label={serviceTitle} open={open[currentServiceId] !== false} onToggle={() => toggle(currentServiceId)}>
            {count === 0 ? <li className="trow muted2 static">Empty. Double-click a song to add it.</li> : null}
            {operator.outline.map((item, index) => (
              <li
                key={item.itemId}
                className={`trow leaf item${item.active ? ' current' : ''}${overId === item.itemId && dragId !== item.itemId ? ' drop' : ''}`}
                draggable
                tabIndex={0}
                aria-current={item.active ? 'true' : undefined}
                aria-label={`${item.title}. Alt plus up or down arrow moves it.`}
                onDragStart={(e) => {
                  setDragId(item.itemId);
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', item.itemId);
                }}
                onDragOver={(e) => {
                  if (dragId === null) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  setOverId(item.itemId);
                }}
                onDragLeave={() => setOverId((o) => (o === item.itemId ? null : o))}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragId !== null && dragId !== item.itemId) dispatch({ type: 'setlist/reorder', itemId: dragId, toIndex: index });
                  setDragId(null);
                  setOverId(null);
                }}
                onDragEnd={() => {
                  setDragId(null);
                  setOverId(null);
                }}
                onClick={() => dispatch({ type: 'jump', itemIndex: item.itemIndex, sectionIndex: 0 })}
                onDoubleClick={() => onEditItem(item.itemId)}
                onContextMenu={(e) =>
                  ctx.open(e, [
                    { label: 'Go live', hint: 'Click', onSelect: () => dispatch({ type: 'jump', itemIndex: item.itemIndex, sectionIndex: 0 }) },
                    { label: item.itemKind === 'song' ? 'Edit song...' : 'Edit...', hint: 'Double-click', onSelect: () => (item.songId ? onEditSong(item.songId) : onEditItem(item.itemId)) },
                    'separator',
                    { label: 'Duplicate', onSelect: () => dispatch({ type: 'setlist/duplicate', itemId: item.itemId }) },
                    { label: 'Move up', hint: 'Alt ↑', disabled: index === 0, onSelect: () => move(item.itemId, index, -1) },
                    { label: 'Move down', hint: 'Alt ↓', disabled: index >= count - 1, onSelect: () => move(item.itemId, index, 1) },
                    'separator',
                    { label: 'Remove from the service', hint: 'Delete', onSelect: () => dispatch({ type: 'setlist/remove', itemId: item.itemId }) }
                  ])
                }
                onKeyDown={(e) => {
                  if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
                    e.preventDefault();
                    e.stopPropagation();
                    move(item.itemId, index, e.key === 'ArrowUp' ? -1 : 1);
                  } else if (e.key === 'Enter') {
                    dispatch({ type: 'jump', itemIndex: item.itemIndex, sectionIndex: 0 });
                  } else if (e.key === 'Delete') {
                    dispatch({ type: 'setlist/remove', itemId: item.itemId });
                  }
                }}
              >
                <Icon name={KIND_ICON[item.itemKind]} size={14} />
                <span className="grow">{item.title}</span>
                {item.minutes !== null ? <span className="count">{item.minutes}:00</span> : null}
                {item.active ? <span className="live-dot" role="img" aria-label="Current item" /> : null}
                <span className="row-tools">
                  <button type="button" className="mini" aria-label={`Remove ${item.title} from the service`} title="Remove from the service" onClick={(e) => { e.stopPropagation(); dispatch({ type: 'setlist/remove', itemId: item.itemId }); }}>
                    <Icon name="x" size={13} />
                  </button>
                </span>
              </li>
            ))}
          </Folder>

          {others.map((s) => (
            <li key={s.id} role="none">
              <button
                type="button"
                className="trow folder"
                title="Open this service"
                onClick={() => dispatch({ type: 'service/open', id: s.id })}
                onContextMenu={(e) =>
                  ctx.open(e, [
                    { label: 'Open this service', onSelect: () => dispatch({ type: 'service/open', id: s.id }) },
                    { label: 'Duplicate this service', onSelect: () => dispatch({ type: 'service/duplicate', id: s.id }) },
                    'separator',
                    { label: 'Manage services...', onSelect: onOpenServices }
                  ])
                }
              >
                <Icon name="right" size={12} />
                <Icon name="folder" size={14} />
                <span className="grow">
                  {s.title} <span className="muted2">&middot; {prettyDate(s.date)}</span>
                </span>
                <span className="count">{s.itemCount}</span>
              </button>
            </li>
          ))}
          <li className="trow leaf">
            <button type="button" className="linkish" onClick={onOpenServices}>
              <Icon name="calendar" size={14} /> Manage services...
            </button>
          </li>
        </ul>
      </div>
    </aside>
  );
}

