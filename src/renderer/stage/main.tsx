import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { clockElapsedMs, formatClock } from '../../core/timers';
import type { StageView } from '../../core/types';
import { ChordLines, chordKey } from '../shared/ChordLines';
import { ErrorBoundary } from '../shared/ErrorBoundary';
import { FitText } from '../shared/FitText';
import '../styles.css';

const EMPTY: StageView = {
  clock: { startedAt: null, elapsedMs: 0, plannedMin: 70 },
  mode: 'logo',
  songTitle: null,
  sectionLabel: null,
  lines: [],
  chords: null,
  nextLabel: null,
  nextLines: [],
  nextChords: null
};

const MODE_NOTE: Record<StageView['mode'], string | null> = {
  live: null,
  blank: 'Main screen is BLANK',
  logo: 'Main screen shows the WELCOME slide',
  clear: 'Main screen text is CLEARED',
  share: 'Main screen shows a SHARED screen'
};

function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

/** For the band and singers: the current slide very large, what comes next, and the clocks. */
function StageApp(): React.JSX.Element {
  const [view, setView] = useState<StageView>(EMPTY);
  const now = useNow();

  useEffect(() => {
    let cancelled = false;
    void window.xp.getStageView().then((v) => {
      if (!cancelled) setView(v);
    });
    const off = window.xp.onStageView(setView);
    return () => {
      cancelled = true;
      off();
    };
  }, []);

  const note = MODE_NOTE[view.mode];
  const time = new Date(now).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const elapsed = formatClock(clockElapsedMs(view.clock, now) / 1000);
  const planned = formatClock(view.clock.plannedMin * 60);
  return (
    <div className="stage-display">
      <header className="sd-head">
        <span>{view.sectionLabel ? `${view.sectionLabel} · ${view.songTitle ?? ''}` : 'X-Presenter'}</span>
        {note ? <span className="sd-note">{note}</span> : null}
        <span className="sd-clocks">
          <span aria-label="Time of day">{time}</span>
          <span aria-label="Service clock">
            {elapsed} <span className="sd-planned">/ {planned}</span>
          </span>
        </span>
      </header>
      <section className="sd-current" aria-label="Current slide">
        {view.lines.length > 0 ? (
          view.chords ? (
            <FitText
              lines={view.lines}
              content={<ChordLines lines={view.lines} chords={view.chords} />}
              contentKey={chordKey(view.lines, view.chords)}
              minPerHeight={0.04}
              maxPerHeight={0.1}
            />
          ) : (
            <FitText lines={view.lines} minPerHeight={0.04} maxPerHeight={0.14} />
          )
        ) : (
          <p className="sd-empty">Waiting for the first slide</p>
        )}
      </section>
      <section className="sd-next" aria-label="Next slide">
        <div className="sd-next-label">NEXT{view.nextLabel ? ` · ${view.nextLabel}` : ''}</div>
        <div className="sd-next-text">
          {view.nextLines.length > 0 ? (
            view.nextChords ? (
              <FitText
                lines={view.nextLines}
                content={<ChordLines lines={view.nextLines} chords={view.nextChords} />}
                contentKey={chordKey(view.nextLines, view.nextChords)}
                minPerHeight={0.035}
                maxPerHeight={0.1}
              />
            ) : (
              <FitText lines={view.nextLines} minPerHeight={0.04} maxPerHeight={0.1} />
            )
          ) : (
            <p className="sd-empty">End of service</p>
          )}
        </div>
      </section>
    </div>
  );
}

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <ErrorBoundary autoRetryMs={600} fallback={() => <div className="stage-display" />}>
        <StageApp />
      </ErrorBoundary>
    </StrictMode>
  );
}
