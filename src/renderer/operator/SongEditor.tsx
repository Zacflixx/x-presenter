import { useMemo, useState } from 'react';
import { parseSong } from '../../core/parser';
import type { Background } from '../../core/types';
import { BackgroundPicker } from './BackgroundPicker';
import { Modal } from './Modal';

interface SongEditorProps {
  readonly initial: {
    readonly id: string | null;
    readonly title: string;
    readonly source: string;
    readonly background: Background | null;
  };
  readonly defaultBackground: Background;
  readonly onSave: (id: string | null, title: string, source: string, background: Background | null) => void;
  readonly onCancel: () => void;
}

export function SongEditor({ initial, defaultBackground, onSave, onCancel }: SongEditorProps): React.JSX.Element {
  const [title, setTitle] = useState(initial.title);
  const [source, setSource] = useState(initial.source);
  const [background, setBackground] = useState<Background | null>(initial.background);
  const [showBackground, setShowBackground] = useState(initial.background !== null);

  const parsed = useMemo(() => parseSong(source, { title }), [source, title]);
  const slideCount = parsed.sections.reduce((n, s) => n + s.slides.length, 0);
  const canSave = parsed.sections.length > 0;

  return (
    <Modal title={initial.id ? 'Edit song' : 'New song'} onClose={onCancel} wide>
      <label className="field">
        <span>Title</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={parsed.title} />
      </label>
      <label className="field grow">
        <span>Lyrics (plain text or ChordPro). Put a heading such as Verse 1 or Chorus on its own line.</span>
        <textarea
          value={source}
          onChange={(e) => setSource(e.target.value)}
          spellCheck={false}
          placeholder={'Verse 1\nFirst line\nSecond line\n\nChorus\nSing this part'}
        />
      </label>
      <p className="muted2" aria-live="polite">
        {canSave
          ? `Format: ${parsed.format === 'chordpro' ? 'ChordPro' : 'plain lyrics'}. ${parsed.sections.length} sections, ${slideCount} slides: ${parsed.sections.map((s) => s.label).join(', ')}.`
          : 'No lyrics found yet.'}
      </p>

      {showBackground ? (
        <BackgroundPicker value={background} onChange={setBackground} inheritLabel="Use the default" inheritedFrom={defaultBackground} />
      ) : (
        <div className="row">
          <button type="button" onClick={() => setShowBackground(true)}>
            Give this song its own background
          </button>
        </div>
      )}

      <div className="row end">
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
        <button
          type="button"
          className="primary"
          disabled={!canSave}
          onClick={() => onSave(initial.id, title.trim() === '' ? parsed.title : title.trim(), source, background)}
        >
          Save song
        </button>
      </div>
    </Modal>
  );
}
