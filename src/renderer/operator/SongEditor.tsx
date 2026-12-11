import { useMemo, useState } from 'react';
import { withSongInfo } from '../../core/licence';
import { parseSong } from '../../core/parser';
import { hasChords, songKeyOf, transposeSource } from '../../core/transpose';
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
  /** False for a church that does not use CCLI: the CCLI number and copyright boxes are hidden. */
  readonly licenceTools: boolean;
  readonly onSave: (id: string | null, title: string, source: string, background: Background | null) => void;
  readonly onCancel: () => void;
}

export function SongEditor({ initial, defaultBackground, licenceTools, onSave, onCancel }: SongEditorProps): React.JSX.Element {
  const [title, setTitle] = useState(initial.title);
  const [source, setSource] = useState(initial.source);
  const [background, setBackground] = useState<Background | null>(initial.background);
  const [showBackground, setShowBackground] = useState(initial.background !== null);

  const parsed = useMemo(() => parseSong(source, { title }), [source, title]);
  // The licence details are typed here and written into the song as {author}, {copyright} and {ccli} lines.
  const [info, setInfo] = useState(() => {
    const first = parseSong(initial.source, { title: initial.title });
    return { author: first.author ?? '', ccli: first.ccli ?? '', copyright: first.copyright ?? '' };
  });
  const changeInfo = (next: { author: string; ccli: string; copyright: string }): void => {
    setInfo(next);
    setSource((s) => withSongInfo(s, { author: next.author || null, ccli: next.ccli || null, copyright: next.copyright || null }));
  };
  const slideCount = parsed.sections.reduce((n, s) => n + s.slides.length, 0);
  const canSave = parsed.sections.length > 0;

  return (
    <Modal title={initial.id ? 'Edit song' : 'New song'} onClose={onCancel} wide>
      <label className="field">
        <span>Title</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={parsed.title} />
      </label>
      <div className="row wrap">
        <label className="field grow">
          <span>Writer</span>
          <input value={info.author} maxLength={200} onChange={(e) => changeInfo({ ...info, author: e.target.value })} placeholder="Who wrote it" />
        </label>
        {licenceTools ? (
          <>
            <label className="field">
              <span>CCLI song number</span>
              <input value={info.ccli} maxLength={20} inputMode="numeric" onChange={(e) => changeInfo({ ...info, ccli: e.target.value })} placeholder="For example 1234567" />
            </label>
            <label className="field grow">
              <span>Copyright line</span>
              <input value={info.copyright} maxLength={200} onChange={(e) => changeInfo({ ...info, copyright: e.target.value })} placeholder="For example © 2020 Name Music" />
            </label>
          </>
        ) : null}
      </div>
      {hasChords(source) ? (
        <div className="row wrap" role="group" aria-label="Transpose">
          <span className="muted2">Key</span>
          <strong aria-live="polite">{songKeyOf(source) ?? '?'}</strong>
          <button type="button" className="sm" onClick={() => setSource((s) => transposeSource(s, -1))} aria-label="Transpose down a semitone">
            Down
          </button>
          <button type="button" className="sm" onClick={() => setSource((s) => transposeSource(s, 1))} aria-label="Transpose up a semitone">
            Up
          </button>
          <span className="muted2">Moves every chord and the key by a semitone. The words stay the same. Save to keep it.</span>
        </div>
      ) : null}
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
