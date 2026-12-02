import { useCallback, useMemo, useState } from 'react';
import type { AppAction } from '../../core/ipc';
import type { OperatorView } from '../../core/types';
import { lyricsToSlideView, operatorToSlideView } from '../../core/view';
import type { FitResult } from '../shared/FitText';
import { ScaledStage } from '../shared/Stage';
import { Icon } from './Icons';

interface OutputPanelProps {
  readonly view: OperatorView;
  readonly dispatch: (action: AppAction) => void;
}

const MODE_TEXT = { live: 'LIVE', blank: 'BLANK', logo: 'LOGO', clear: 'CLEAR' } as const;

function Meter({ fit, showing }: { fit: FitResult | null; showing: boolean }): React.JSX.Element {
  if (!showing || !fit) {
    return (
      <div className="meter" aria-label="Auto-fit">
        <span className="aa" aria-hidden="true">Aa</span>
        <span className="muted2">Auto-fit: no lyrics on screen</span>
      </div>
    );
  }
  const range = Math.max(1, fit.maxPt - fit.minPt);
  const pct = Math.min(100, Math.max(0, ((fit.pt1080 - fit.minPt) / range) * 100));
  return (
    <div className="meter" role="group" aria-label="Auto-fit">
      <div className="row spread">
        <span className="row">
          <span className="aa" aria-hidden="true">Aa</span>
          <strong>
            Auto-fit {fit.pt1080} pt &middot; {fit.lines} {fit.lines === 1 ? 'line' : 'lines'} &middot; {fit.fits ? 'fits' : 'too long'}
          </strong>
        </span>
        {fit.fits ? (
          <span className="pill ok">
            <Icon name="check" size={14} /> Fits
          </span>
        ) : (
          <span className="pill gold">Too long</span>
        )}
      </div>
      <div className="gauge" aria-hidden="true">
        <span className="gauge-fill" style={{ width: `${pct}%` }} />
        <span className="gauge-mark" style={{ left: `${pct}%` }} />
      </div>
      <div className="row spread muted2">
        <span>Min {fit.minPt}</span>
        <span>Max {fit.maxPt}</span>
      </div>
    </div>
  );
}

export function OutputPanel({ view, dispatch }: OutputPanelProps): React.JSX.Element {
  const [fit, setFit] = useState<FitResult | null>(null);
  const onFit = useCallback((next: FitResult | null): void => {
    // Keep the old object when nothing changed, so measuring never causes another render.
    setFit((prev) =>
      prev && next && prev.pt1080 === next.pt1080 && prev.lines === next.lines && prev.fits === next.fits && prev.minPt === next.minPt && prev.maxPt === next.maxPt
        ? prev
        : next
    );
  }, []);
  const live = useMemo(() => operatorToSlideView(view), [view]);
  const nextView = useMemo(() => lyricsToSlideView(view.next), [view.next]);
  const showing = live.kind === 'lyrics';
  const nextFirstLine = view.next?.lines[0] ?? null;

  return (
    <aside className="output" aria-label="Output">
      <div className="row spread">
        <span className="row">
          <span className="caption">LIVE OUTPUT</span>
          <span className={`live-pill ${view.mode}`} role="status">
            <span className="dot" aria-hidden="true" />
            {MODE_TEXT[view.mode]}
          </span>
        </span>
        {view.current ? (
          <span className="muted2">
            Slide {view.current.songSlideNumber} &middot; {view.current.sectionLabel}
          </span>
        ) : null}
      </div>

      <div className={`preview-frame ${view.mode}`}>
        <ScaledStage view={live} onFit={onFit} />
      </div>

      <Meter fit={fit} showing={showing} />

      <div className="row spread">
        <span className="caption">NEXT</span>
        {view.next ? (
          <span className="muted2">
            Slide {view.next.songSlideNumber} &middot; {view.next.sectionLabel}
          </span>
        ) : null}
      </div>
      <div className="next-row">
        <div className="next-thumb">
          {nextView ? <ScaledStage view={nextView} /> : <div className="end-note muted2">End of service</div>}
        </div>
        <ul className="then" aria-label="Coming up after next">
          {view.upcoming.map((u, i) => (
            <li key={`${u.songSlideNumber}-${i}`}>
              <span className="caption">THEN</span>
              <strong>{u.sectionLabel}</strong>
              <span className="muted2">Slide {u.songSlideNumber}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="stage-note" aria-label="Stage view: next line">
        <div className="caption">STAGE VIEW &middot; NEXT LINE</div>
        <div className="stage-line">{nextFirstLine ?? 'End of service'}</div>
      </div>

      <div className="nav">
        <button type="button" className="nav-btn" onClick={() => dispatch({ type: 'prev' })}>
          <Icon name="left" /> Previous <kbd>&larr;</kbd>
        </button>
        <button type="button" className="nav-btn primary" onClick={() => dispatch({ type: 'next' })}>
          Next slide <kbd>Space</kbd> <Icon name="right" />
        </button>
      </div>
    </aside>
  );
}
