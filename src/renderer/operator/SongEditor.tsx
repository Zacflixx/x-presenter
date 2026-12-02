import { useEffect, useMemo, useRef, useState } from 'react';
import { parseSong } from '../../core/parser';

interface SongEditorProps {
  readonly initial: { readonly id: string | null; readonly title: string; readonly source: string };
  readonly onSave: (id: string | null, title: string, source: string) => void;
  readonly onCancel: () => void;
}

export function SongEditor({ initial, onSave, onCancel }: SongEditorProps): React.JSX.Element {
  const [title, setTitle] = useState(initial.title);
  const [source, setSource] = useState(initial.source);
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  const parsed = useMemo(() => parseSong(source, { title }), [source, title]);
  const slideCount = parsed.sections.reduce((n, s) => n + s.slides.length, 0);
  const canSave = parsed.sections.length > 0;

  return (
    <div
      className="modal-backdrop"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onCancel();
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="editor-heading">
        <h2 id="editor-heading">{initial.id ? 'Edit song' : 'New song'}</h2>
        <label className="field">
          <span>Title</span>
          <input
            ref={titleRef}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={parsed.title}
          />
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
        <p className="muted" aria-live="polite">
          {canSave
            ? `Format: ${parsed.format === 'chordpro' ? 'ChordPro' : 'plain lyrics'}. ${parsed.sections.length} sections, ${slideCount} slides: ${parsed.sections.map((s) => s.label).join(', ')}.`
            : 'No lyrics found yet.'}
        </p>
        <div className="row end">
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className="primary"
            disabled={!canSave}
            onClick={() => onSave(initial.id, title.trim() === '' ? parsed.title : title.trim(), source)}
          >
            Save song
          </button>
        </div>
      </div>
    </div>
  );
}
