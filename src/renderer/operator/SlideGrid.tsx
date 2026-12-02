import { useState } from 'react';
import type { AppAction } from '../../core/ipc';
import type { OperatorView, SongOverview } from '../../core/types';

interface SlideGridProps {
  readonly view: OperatorView;
  readonly dispatch: (action: AppAction) => void;
}

function CueBar({ song, dispatch }: { song: SongOverview; dispatch: (a: AppAction) => void }): React.JSX.Element {
  const [draft, setDraft] = useState<string | null>(null);
  const save = (): void => {
    if (draft !== null && draft.trim() !== (song.cue ?? '')) {
      dispatch({ type: 'setlist/cue', itemId: song.itemId, cue: draft });
    }
    setDraft(null);
  };

  if (draft !== null) {
    return (
      <div className="cue editing">
        <span className="cue-label">CUE</span>
        <input
          autoFocus
          value={draft}
          maxLength={300}
          aria-label="Cue note for this item"
          placeholder="For example: Hold on the chorus, then move to verse 4"
          onChange={(e) => setDraft(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => {
            if (e.key === 'Enter') save();
            if (e.key === 'Escape') {
              e.stopPropagation();
              setDraft(null);
            }
          }}
        />
      </div>
    );
  }
  return (
    <button type="button" className="cue" onClick={() => setDraft(song.cue ?? '')} aria-label="Edit cue note for this item">
      <span className="cue-label">CUE</span>
      <span className={song.cue ? '' : 'muted2'}>{song.cue ?? 'Add a cue note for this item'}</span>
    </button>
  );
}

export function SlideGrid({ view, dispatch }: SlideGridProps): React.JSX.Element {
  const song = view.song;
  if (!song) {
    return (
      <section className="centre empty" aria-label="Slides">
        <h2>Nothing in the service yet</h2>
        <p className="muted2">Search for a song at the top left, or open the song library, and add it to the service.</p>
      </section>
    );
  }

  const total = song.slides.length;
  const jump = (sectionIndex: number, slideIndex?: number): void =>
    dispatch(
      slideIndex === undefined
        ? { type: 'jump', itemIndex: song.itemIndex, sectionIndex }
        : { type: 'jump', itemIndex: song.itemIndex, sectionIndex, slideIndex }
    );

  return (
    <section className="centre" aria-label="Slides">
      <div className="song-head">
        <div className="caption">
          NOW SHOWING &middot; ITEM {song.itemIndex + 1} OF {song.itemCount}
        </div>
        <div className="row wrap">
          <h2 className="song-title">{song.title}</h2>
          {song.key ? <span className="pill gold">Key {song.key}</span> : null}
          {song.author ? <span className="pill">{song.author}</span> : null}
          <span className="pill teal">
            {song.currentSlide + 1} of {total}
          </span>
        </div>
      </div>

      <div className="ribbon" role="img" aria-label={`Slide ${song.currentSlide + 1} of ${total}`}>
        {song.slides.map((s) => (
          <span key={s.index} className={s.current ? 'seg-r current' : 'seg-r'} data-kind={s.kind} />
        ))}
      </div>

      <div className="jumpbar" role="group" aria-label="Jump to section">
        {song.sections.map((section, i) => (
          <button
            key={section.index}
            type="button"
            className={section.active ? 'jump on' : 'jump'}
            data-kind={section.kind}
            aria-pressed={section.active}
            aria-label={`Jump to ${section.label}${i < 9 ? `, key ${i + 1}` : ''}`}
            onClick={() => jump(section.index)}
          >
            <span className="kdot" aria-hidden="true" />
            {section.short}
            {i < 9 ? <kbd>{i + 1}</kbd> : null}
          </button>
        ))}
      </div>

      <ul className="grid" aria-label="All slides in this song">
        {song.slides.map((s) => (
          <li key={s.index}>
            <button
              type="button"
              className={`card${s.current ? ' live' : ''}${s.next ? ' next' : ''}`}
              data-kind={s.kind}
              aria-current={s.current ? 'true' : undefined}
              aria-label={`Slide ${s.index + 1}, ${s.sectionLabel}${s.current ? ', live' : s.next ? ', next' : ''}: ${s.lines[0] ?? ''}`}
              onClick={() => jump(s.sectionIndex, s.slideIndex)}
            >
              <span className="card-head">
                <span className="card-tag">
                  <span className="num">{s.index + 1}</span>
                  {s.sectionLabel}
                </span>
                {s.current ? <span className="badge-live">LIVE</span> : s.next ? <span className="badge-next">NEXT</span> : null}
              </span>
              <span className="card-text">{s.lines.join('\n')}</span>
            </button>
          </li>
        ))}
      </ul>

      <CueBar key={song.itemId} song={song} dispatch={dispatch} />

      <div className="legend">
        <span className="legend-item" data-kind="verse"><span className="kdot" aria-hidden="true" />Verse</span>
        <span className="legend-item" data-kind="chorus"><span className="kdot" aria-hidden="true" />Chorus</span>
        <span className="legend-item" data-kind="bridge"><span className="kdot" aria-hidden="true" />Bridge</span>
        <span className="legend-item" data-kind="tag"><span className="kdot" aria-hidden="true" />Tag / ending</span>
        <span className="spacer" />
        <span className="muted2">Click a slide to take it live</span>
      </div>
    </section>
  );
}
