import { useEffect, useMemo, useState } from 'react';
import type { AppAction, EditableSong } from '../../core/ipc';
import { parseSong } from '../../core/parser';
import { DEFAULT_MAX_LINES, MAX_LINES_LIMIT } from '../../core/slides';
import { Modal } from './Modal';

interface ReflowDialogProps {
  readonly songId: string;
  readonly dispatch: (action: AppAction) => void;
  readonly onClose: () => void;
}

const CHOICES = Array.from({ length: MAX_LINES_LIMIT }, (_, i) => i + 1);

/** Choose how many lines go on one slide for a song, and see the result before saving. */
export function ReflowDialog({ songId, dispatch, onClose }: ReflowDialogProps): React.JSX.Element {
  const [song, setSong] = useState<EditableSong | null>(null);
  const [lines, setLines] = useState<number>(DEFAULT_MAX_LINES);

  useEffect(() => {
    let cancelled = false;
    void window.xp.getSong(songId).then((s) => {
      if (cancelled || !s) return;
      setSong(s);
      setLines(s.maxLines ?? DEFAULT_MAX_LINES);
    });
    return () => {
      cancelled = true;
    };
  }, [songId]);

  const parsed = useMemo(() => (song ? parseSong(song.source, { title: song.title, maxLinesPerSlide: lines }) : null), [song, lines]);
  const slides = parsed?.sections.flatMap((s) => s.slides.map((slide) => ({ label: s.label, lines: slide.lines }))) ?? [];

  return (
    <Modal title={song ? `Reflow: ${song.title}` : 'Reflow'} onClose={onClose} wide>
      <p className="muted2">Choose the most lines allowed on one slide. Long sections are split as evenly as possible. This changes the song everywhere it is used.</p>
      <div className="row wrap" role="radiogroup" aria-label="Lines per slide">
        {CHOICES.map((n) => (
          <button key={n} type="button" role="radio" aria-checked={lines === n} className={lines === n ? 'radio on' : 'radio'} onClick={() => setLines(n)}>
            {n} {n === 1 ? 'line' : 'lines'}
            {n === DEFAULT_MAX_LINES ? ' (default)' : ''}
          </button>
        ))}
      </div>
      <p role="status">
        {parsed ? `${slides.length} slides in ${parsed.sections.length} sections.` : 'Loading...'}
      </p>
      <ul className="reflow-preview" aria-label="Preview of the slides">
        {slides.map((s, i) => (
          <li key={i} className="reflow-slide">
            <span className="muted2">
              {i + 1} &middot; {s.label}
            </span>
            <span className="reflow-text">{s.lines.join('\n')}</span>
          </li>
        ))}
      </ul>
      <div className="row end">
        <button
          type="button"
          onClick={() => {
            dispatch({ type: 'song/reflow', id: songId, maxLines: null });
            onClose();
          }}
        >
          Use the default
        </button>
        <button type="button" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="primary"
          disabled={!song}
          onClick={() => {
            dispatch({ type: 'song/reflow', id: songId, maxLines: lines });
            onClose();
          }}
        >
          Apply
        </button>
      </div>
    </Modal>
  );
}
