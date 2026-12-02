import type { AppAction } from '../../core/ipc';
import type { AppSnapshot, Prop } from '../../core/types';
import { mediaUrl } from '../shared/Stage';
import { Icon } from './Icons';

interface PropsPanelProps {
  readonly snapshot: AppSnapshot;
  readonly dispatch: (action: AppAction) => void;
  readonly onEdit: (prop: Prop | null) => void;
}

/** Things to show over the slides, such as a speaker's name or a logo. One at a time; Blank hides them with the slide. */
export function PropsPanel({ snapshot, dispatch, onEdit }: PropsPanelProps): React.JSX.Element {
  const { settings, activePropId } = snapshot;
  return (
    <ul className="bin-items prop-list" aria-label="Props">
      {settings.props.map((p) => {
        const on = p.id === activePropId;
        return (
          <li key={p.id} className="has-remove prop-card">
            <button
              type="button"
              className={on ? 'bin-item on' : 'bin-item'}
              aria-pressed={on}
              aria-label={`${on ? 'Hide' : 'Show'} ${p.name}`}
              onClick={() => dispatch({ type: 'prop/show', id: on ? null : p.id })}
            >
              <span className="bin-thumb prop-thumb">
                {p.kind === 'logo' && p.image ? (
                  <img src={mediaUrl(p.image)} alt="" />
                ) : (
                  <span className="prop-thumb-text">
                    <strong>{p.title}</strong>
                    <span>{p.subtitle}</span>
                  </span>
                )}
                <span className="play-badge" aria-hidden="true">
                  {on ? 'On' : p.kind === 'logo' ? 'Logo' : 'Name'}
                </span>
              </span>
              <span className="bin-name">{p.name}</span>
            </button>
            <span className="prop-tools">
              <button type="button" className="mini" aria-label={`Edit ${p.name}`} title="Edit" onClick={() => onEdit(p)}>
                <Icon name="edit" size={12} />
              </button>
              <button
                type="button"
                className="mini"
                aria-label={`Delete ${p.name}`}
                title="Delete"
                onClick={() => {
                  if (window.confirm(`Delete the prop "${p.name}"?`)) dispatch({ type: 'prop/delete', id: p.id });
                }}
              >
                <Icon name="x" size={12} />
              </button>
            </span>
          </li>
        );
      })}
      <li>
        <button type="button" className="bin-item import" onClick={() => onEdit(null)}>
          <span className="bin-thumb add">
            <Icon name="plus" size={20} />
          </span>
          <span className="bin-name">New prop...</span>
        </button>
      </li>
      <li className="bin-hint muted2">Click a prop to show it over the slides, and again to hide it. F4 hides it.</li>
    </ul>
  );
}
