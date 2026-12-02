import { useMemo, useState } from 'react';
import type { AppAction } from '../../core/ipc';
import { POSITIONS } from '../../core/props';
import { styleFor } from '../../core/style';
import type { AppSettings, Prop, PropPosition } from '../../core/types';
import { mediaUrl, ScaledStage } from '../shared/Stage';
import { Modal } from './Modal';

interface PropEditorProps {
  /** The prop being edited, or null to make a new one. */
  readonly prop: Prop | null;
  readonly settings: AppSettings;
  readonly dispatch: (action: AppAction) => void;
  readonly onClose: () => void;
}

const POSITION_LABELS: Record<PropPosition, string> = {
  'top-left': 'Top left',
  'top-right': 'Top right',
  'bottom-left': 'Bottom left',
  'bottom-right': 'Bottom right',
  centre: 'Centre'
};

/** Make or change a prop: a name bar for a speaker, or a logo that stays in a corner. */
export function PropEditor({ prop, settings, dispatch, onClose }: PropEditorProps): React.JSX.Element {
  const [kind, setKind] = useState<Prop['kind']>(prop?.kind ?? 'text');
  const [name, setName] = useState(prop?.name ?? '');
  const [title, setTitle] = useState(prop?.title ?? '');
  const [subtitle, setSubtitle] = useState(prop?.subtitle ?? '');
  const [image, setImage] = useState<string | null>(prop?.image ?? null);
  const [position, setPosition] = useState<PropPosition>(prop?.position ?? 'bottom-left');
  const [size, setSize] = useState(prop?.size ?? 40);

  const pictures = settings.media.filter((m) => m.kind === 'image');
  const draft: Prop = { id: prop?.id ?? '', kind, name, title, subtitle, image, position, size };
  const valid = kind === 'logo' ? image !== null : title.trim() !== '' || subtitle.trim() !== '';

  const preview = useMemo(
    () => ({
      kind: 'clear' as const,
      style: styleFor(settings.defaultBackground),
      message: null,
      prop: { kind, title: title || 'Name of speaker', subtitle: subtitle || 'Welcome to church', image, position, size }
    }),
    [kind, title, subtitle, image, position, size, settings.defaultBackground]
  );

  const importPicture = (): void => {
    void window.xp.pickImage().then((ref) => {
      if (ref) setImage(ref.file);
    });
  };

  return (
    <Modal title={prop ? 'Edit prop' : 'New prop'} onClose={onClose} wide>
      <div className="row" role="radiogroup" aria-label="Kind of prop">
        <button type="button" role="radio" aria-checked={kind === 'text'} className={kind === 'text' ? 'radio on' : 'radio'} onClick={() => setKind('text')}>
          Name bar (lower third)
        </button>
        <button type="button" role="radio" aria-checked={kind === 'logo'} className={kind === 'logo' ? 'radio on' : 'radio'} onClick={() => setKind('logo')}>
          Logo or picture
        </button>
      </div>

      <div className="two-col">
        <div className="stack">
          <label className="field">
            <span>Name of this prop (for you)</span>
            <input value={name} maxLength={60} placeholder={kind === 'logo' ? 'Church logo' : 'Speaker name'} onChange={(e) => setName(e.target.value)} />
          </label>
          {kind === 'text' ? (
            <>
              <label className="field">
                <span>Main line (bold)</span>
                <input value={title} maxLength={120} placeholder="Pastor Sam" onChange={(e) => setTitle(e.target.value)} />
              </label>
              <label className="field">
                <span>Second line</span>
                <input value={subtitle} maxLength={120} placeholder="Welcome to church" onChange={(e) => setSubtitle(e.target.value)} />
              </label>
            </>
          ) : (
            <div className="field">
              <span>Picture (a PNG keeps its transparency)</span>
              <ul className="prop-pictures" aria-label="Pictures">
                {pictures.map((p) => (
                  <li key={p.file}>
                    <button type="button" className={image === p.file ? 'bin-item on' : 'bin-item'} aria-pressed={image === p.file} aria-label={p.name} onClick={() => setImage(p.file)}>
                      <span className="bin-thumb" style={{ backgroundImage: `url("${mediaUrl(p.file)}")` }} />
                    </button>
                  </li>
                ))}
                <li>
                  <button type="button" className="sm" onClick={importPicture}>
                    Import picture...
                  </button>
                </li>
              </ul>
            </div>
          )}
          <div className="row wrap">
            <label className="row">
              <span>Position</span>
              <select value={position} onChange={(e) => setPosition(e.target.value as PropPosition)}>
                {POSITIONS.map((p) => (
                  <option key={p} value={p}>
                    {POSITION_LABELS[p]}
                  </option>
                ))}
              </select>
            </label>
            <label className="row">
              <span>Size</span>
              <input type="range" min={5} max={60} value={size} aria-label="Width as a percentage of the screen" onChange={(e) => setSize(Number(e.target.value))} />
              <span className="muted2">{size}%</span>
            </label>
          </div>
        </div>
        <div className="bg-preview" aria-label="Preview">
          <ScaledStage view={preview} />
        </div>
      </div>

      <div className="row end">
        <button type="button" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="primary"
          disabled={!valid}
          onClick={() => {
            dispatch({ type: 'prop/save', prop: draft });
            onClose();
          }}
        >
          Save prop
        </button>
      </div>
    </Modal>
  );
}
