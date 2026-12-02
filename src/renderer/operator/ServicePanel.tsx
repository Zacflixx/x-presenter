import { useMemo, useState } from 'react';
import type { RefObject } from 'react';
import type { AppAction } from '../../core/ipc';
import type { AppSnapshot, ItemDraft, ItemKind } from '../../core/types';
import { Icon } from './Icons';
import type { IconName } from './Icons';
import { Popover } from './Popover';
import { ServiceClock } from './ServiceClock';

interface ServicePanelProps {
  readonly snapshot: AppSnapshot;
  readonly dispatch: (action: AppAction) => void;
  readonly searchRef: RefObject<HTMLInputElement | null>;
  readonly onOpenLibrary: () => void;
  readonly onOpenServices: () => void;
  readonly onOpenAppearance: () => void;
  readonly onAddItem: (draft: ItemDraft) => void;
  readonly onEditItem: (itemId: string) => void;
}

const KIND_ICON: Record<ItemKind, IconName> = {
  song: 'note',
  notice: 'bell',
  reading: 'book',
  welcome: 'home',
  closing: 'heart'
};

const KIND_NAME: Record<ItemKind, string> = {
  song: '',
  notice: 'Notice',
  reading: 'Reading',
  welcome: 'Welcome',
  closing: 'Closing'
};

const NEW_ITEMS: ReadonlyArray<{ label: string; draft: ItemDraft; icon: IconName }> = [
  { label: 'Notice or announcement', draft: { kind: 'notice', title: '', body: '' }, icon: 'bell' },
  { label: 'Reading', draft: { kind: 'reading', reference: '', text: '' }, icon: 'book' },
  { label: 'Welcome slide', draft: { kind: 'welcome' }, icon: 'home' },
  { label: 'Closing blessing', draft: { kind: 'closing', text: '' }, icon: 'heart' }
];

function prettyDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

export function ServicePanel({
  snapshot,
  dispatch,
  searchRef,
  onOpenLibrary,
  onOpenServices,
  onOpenAppearance,
  onAddItem,
  onEditItem
}: ServicePanelProps): React.JSX.Element {
  const { operator, songs, serviceTitle, services, currentServiceId } = snapshot;
  const [query, setQuery] = useState('');
  const [title, setTitle] = useState<string | null>(null);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q === '') return [];
    return songs
      .filter((s) => s.title.toLowerCase().includes(q) || (s.author ?? '').toLowerCase().includes(q))
      .slice(0, 8);
  }, [query, songs]);

  const add = (songId: string): void => {
    dispatch({ type: 'setlist/add', songId });
    setQuery('');
  };

  const date = services.find((s) => s.id === currentServiceId)?.date ?? '';
  const count = operator.outline.length;

  return (
    <aside className="service" aria-label="Service">
      <div className="search">
        <Icon name="search" />
        <input
          ref={searchRef}
          type="search"
          value={query}
          placeholder="Search songs"
          aria-label="Search songs to add to the service"
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              setQuery('');
              e.currentTarget.blur();
            } else if (e.key === 'Enter' && results[0]) {
              add(results[0].id);
            }
          }}
        />
        <kbd>Ctrl K</kbd>
      </div>

      {query.trim() !== '' ? (
        <ul className="results" aria-label="Search results">
          {results.length === 0 ? <li className="muted2 pad">No songs match.</li> : null}
          {results.map((s) => (
            <li key={s.id}>
              <button type="button" className="result" onClick={() => add(s.id)} aria-label={`Add ${s.title} to the service`}>
                <Icon name="plus" size={18} />
                <span className="grow">{s.title}</span>
                <span className="muted2">{s.sectionCount} sections</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="service-head">
        <input
          className="service-title"
          aria-label="Service name"
          value={title ?? serviceTitle}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => {
            if (title !== null && title !== serviceTitle) dispatch({ type: 'service/title', title });
            setTitle(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
        />
        <div className="muted2">
          {prettyDate(date)} &middot; {count} {count === 1 ? 'item' : 'items'}
        </div>
      </div>

      <ol className="items" aria-label="Setlist">
        {count === 0 ? <li className="muted2 pad">Search for a song above, or add an item below.</li> : null}
        {operator.outline.map((item, index) => (
          <li key={item.itemId} className={item.active ? 'item active' : 'item'}>
            <button
              type="button"
              className="item-main"
              aria-current={item.active ? 'true' : undefined}
              onClick={() => dispatch({ type: 'jump', itemIndex: item.itemIndex, sectionIndex: 0 })}
            >
              <span className="tile" aria-hidden="true">
                <Icon name={KIND_ICON[item.itemKind]} />
              </span>
              <span className="item-text">
                <span className="item-title">{item.title}</span>
                <span className="muted2">
                  {item.itemKind === 'song' ? (item.key ? `Key ${item.key} · ` : '') : `${KIND_NAME[item.itemKind]} · `}
                  {item.slideCount} {item.slideCount === 1 ? 'slide' : 'slides'}
                  {item.active ? <span className="now">NOW</span> : null}
                </span>
              </span>
            </button>
            <span className="item-tools">
              <button type="button" className="icon" aria-label={`Edit ${item.title}`} onClick={() => onEditItem(item.itemId)}>
                <Icon name="edit" size={18} />
              </button>
              <button type="button" className="icon" disabled={index === 0} aria-label={`Move ${item.title} up`} onClick={() => dispatch({ type: 'setlist/move', itemId: item.itemId, delta: -1 })}>
                <Icon name="up" size={18} />
              </button>
              <button type="button" className="icon" disabled={index === count - 1} aria-label={`Move ${item.title} down`} onClick={() => dispatch({ type: 'setlist/move', itemId: item.itemId, delta: 1 })}>
                <Icon name="down" size={18} />
              </button>
              <button type="button" className="icon" aria-label={`Remove ${item.title} from the service`} onClick={() => dispatch({ type: 'setlist/remove', itemId: item.itemId })}>
                <Icon name="x" size={18} />
              </button>
            </span>
          </li>
        ))}
      </ol>

      <div className="service-foot">
        <div className="row">
          <button type="button" className="grow" onClick={onOpenLibrary}>
            <Icon name="library" size={18} /> Songs
          </button>
          <Popover
            label="Add an item"
            trigger={({ open, toggle, panelId }) => (
              <button type="button" onClick={toggle} aria-expanded={open} aria-controls={panelId}>
                <Icon name="plus" size={18} /> Add item
              </button>
            )}
          >
            {(close) => (
              <div className="menu" role="menu">
                {NEW_ITEMS.map((n) => (
                  <button
                    key={n.label}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      close();
                      onAddItem(n.draft);
                    }}
                  >
                    <Icon name={n.icon} size={18} /> {n.label}
                  </button>
                ))}
              </div>
            )}
          </Popover>
        </div>
        <div className="row">
          <button type="button" className="grow" onClick={onOpenServices}>
            <Icon name="calendar" size={18} /> Services
          </button>
          <button type="button" className="grow" onClick={onOpenAppearance}>
            <Icon name="image" size={18} /> Appearance
          </button>
        </div>
        <ServiceClock mode={operator.mode} />
      </div>
    </aside>
  );
}
