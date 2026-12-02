import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AppAction } from '../../core/ipc';
import type { CueMode } from '../../core/cues';
import { clockElapsedMs, clockRunning, countdownRemainingMs, countdownRunning, formatClock, formatCountdown } from '../../core/timers';
import type { AppSnapshot } from '../../core/types';
import type { FitResult } from '../shared/FitText';
import { usePersistedFlag } from '../shared/layout';
import { ScaledStage } from '../shared/Stage';
import { Icon } from './Icons';

interface RightPanelProps {
  readonly snapshot: AppSnapshot;
  readonly dispatch: (action: AppAction) => void;
  readonly onEditMessages: () => void;
  readonly onAddCountdown: () => void;
}

/** The current time in milliseconds, refreshed every second. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

const MODE_TEXT = { live: 'Live', blank: 'Blank', logo: 'Logo', clear: 'Cleared', share: 'Sharing' } as const;

/** A panel section you can fold away to make room (remembered between runs). */
function Section({ id, title, label, extra, children }: { id: string; title: string; label: string; extra?: React.ReactNode; children: React.ReactNode }): React.JSX.Element {
  const [open, toggle] = usePersistedFlag(`sec-${id}`, true);
  return (
    <section aria-label={label}>
      <div className="panel-head">
        <button type="button" className="fold-title" aria-expanded={open} onClick={toggle} title={open ? 'Fold this section away' : 'Show this section'}>
          <Icon name={open ? 'down' : 'right'} size={12} />
          {title}
        </button>
        {extra}
      </div>
      {open ? children : null}
    </section>
  );
}

function OutputSection({ snapshot }: { snapshot: AppSnapshot }): React.JSX.Element {
  const view = snapshot.operator;
  const [fit, setFit] = useState<FitResult | null>(null);
  const onFit = useCallback((next: FitResult | null): void => {
    // Keep the old object when nothing changed, so measuring never causes another render.
    setFit((prev) =>
      prev && next && prev.pt1080 === next.pt1080 && prev.lines === next.lines && prev.fits === next.fits ? prev : next
    );
  }, []);
  const showing = view.screen.kind === 'lyrics';

  return (
    <Section
      id="output"
      title="OUTPUT"
      label="Output"
      extra={
        <span className="head-status">
          <span className={view.mode === 'live' ? 'live-dot' : 'live-dot off'} aria-hidden="true" /> {MODE_TEXT[view.mode]}
        </span>
      }
    >
      <div className={`preview-box ${view.mode}`}>
        <ScaledStage view={view.screen} onFit={onFit} />
        {view.current ? (
          <span className="badge tl">
            <span className="live-dot" aria-hidden="true" /> Slide {view.current.songSlideNumber} &middot; {view.current.sectionLabel}
          </span>
        ) : null}
        {showing && fit ? (
          <span className={fit.fits ? 'badge tr' : 'badge tr warn'} role="status">
            {fit.fits ? <Icon name="check" size={12} /> : null} Auto-fit {fit.pt1080} pt &middot; {fit.lines} {fit.lines === 1 ? 'line' : 'lines'}
            {fit.fits ? '' : ' · too long'}
          </span>
        ) : null}
      </div>
    </Section>
  );
}

function StageSection({ snapshot }: { snapshot: AppSnapshot }): React.JSX.Element {
  const view = snapshot.operator;
  const now = useNow();
  const time = new Date(now).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return (
    <Section id="stage" title="STAGE DISPLAY" label="Stage display">
      <div className="stage-card">
        <div className="stage-row">
          <span className="stage-tag">NOW</span>
          <span className="stage-clock">{time}</span>
        </div>
        <div className="stage-line">{view.current?.lines.join(' ') ?? '—'}</div>
        <div className="stage-tag next">NEXT</div>
        <div className="stage-line">{view.next?.lines.join(' ') ?? 'End of service'}</div>
      </div>
    </Section>
  );
}

function mmss(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const s = Math.max(0, total);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function TimersSection({ snapshot, dispatch, onEditMessages, onAddCountdown }: RightPanelProps): React.JSX.Element {
  const { timers, operator, settings, activeMessageId } = snapshot;
  const now = useNow();
  const countdowns = operator.outline.filter((o) => o.minutes !== null);
  const elapsed = clockElapsedMs(timers.clock, now);
  const running = clockRunning(timers.clock);

  return (
    <Section
      id="timers"
      title="TIMERS & MESSAGES"
      label="Timers and messages"
      extra={
        <button type="button" className="linkish" onClick={onEditMessages}>
          Edit messages
        </button>
      }
    >
      <ul className="prows">
        {countdowns.length === 0 ? (
          <li className="prow">
            <Icon name="clock" size={14} />
            <span className="grow muted2">No countdown in this service</span>
            <button type="button" className="sm" onClick={onAddCountdown}>
              Add
            </button>
          </li>
        ) : null}
        {countdowns.map((c) => {
          const total = (c.minutes ?? 0) * 60000;
          const state = timers.countdowns[c.itemId];
          const isRunning = countdownRunning(state, now);
          return (
            <li key={c.itemId} className="prow">
              <Icon name="clock" size={14} />
              <span className="grow">{c.title}</span>
              <span className="time" aria-label={`${c.title}: ${mmss(countdownRemainingMs(state, total, now))} left`}>
                {mmss(countdownRemainingMs(state, total, now))}
              </span>
              <button
                type="button"
                className={isRunning ? 'sm on' : 'sm'}
                onClick={() => dispatch({ type: 'timer/countdown', itemId: c.itemId, op: isRunning ? 'pause' : 'start' })}
              >
                {isRunning ? 'Pause' : 'Start'}
              </button>
              <button type="button" className="sm" onClick={() => dispatch({ type: 'timer/countdown', itemId: c.itemId, op: 'reset' })}>
                Reset
              </button>
            </li>
          );
        })}
        <li className="prow">
          <Icon name="clock" size={14} />
          <span className="grow">Service clock</span>
          <span className="time" aria-label={`Service clock ${formatClock(elapsed / 1000)}`}>
            {formatClock(elapsed / 1000)}
          </span>
          <button type="button" className={running ? 'sm on' : 'sm'} onClick={() => dispatch({ type: 'timer/clock', op: running ? 'pause' : 'start' })}>
            {running ? 'Pause' : 'Start'}
          </button>
          <button type="button" className="sm" onClick={() => dispatch({ type: 'timer/clock', op: 'reset' })}>
            Reset
          </button>
        </li>
        <li className="prow sub">
          <span className="grow muted2">Planned length</span>
          <input
            type="number"
            min={1}
            max={600}
            className="mini-input"
            value={timers.clock.plannedMin}
            aria-label="Planned length in minutes"
            onChange={(e) => dispatch({ type: 'timer/clock', op: 'planned', minutes: Number(e.target.value) })}
          />
          <span className="muted2">min</span>
          <span className="bar" aria-hidden="true">
            <span style={{ width: `${Math.min(100, (elapsed / (timers.clock.plannedMin * 60000)) * 100)}%` }} />
          </span>
        </li>
        {settings.messages.map((m) => {
          const active = m.id === activeMessageId;
          return (
            <li key={m.id} className="prow">
              <Icon name="bell" size={14} />
              <span className="grow">{m.text}</span>
              <button
                type="button"
                className={active ? 'sm on' : 'sm'}
                aria-pressed={active}
                onClick={() => dispatch({ type: 'message/show', id: active ? null : m.id })}
              >
                {active ? 'Hide' : 'Show'}
              </button>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

function LayersSection({ snapshot }: { snapshot: AppSnapshot }): React.JSX.Element {
  const view = snapshot.operator;
  const { defaultBackground, media } = snapshot.settings;
  const mediaName = useMemo(() => {
    const screen = view.screen;
    if (screen.kind === 'share') return `Shared: ${screen.name}`;
    if (screen.kind !== 'blank' && screen.style.video) {
      const loop = screen.style.video;
      return media.find((m) => m.file === loop)?.name ?? 'Loop';
    }
    const image = screen.kind === 'blank' ? null : screen.style.image;
    if (image) return media.find((m) => m.file === image)?.name ?? 'Picture';
    if (screen.kind === 'blank') return 'None (black)';
    return defaultBackground.kind === 'image' ? 'Default picture' : 'Colour / gradient';
  }, [view.screen, media, defaultBackground]);

  return (
    <Section id="layers" title="LAYERS" label="Layers">
      <dl className="layers">
        <div>
          <dt>
            <span className="live-dot" aria-hidden="true" /> Slide
          </dt>
          <dd>{view.current?.sectionLabel ?? 'None'}</dd>
        </div>
        <div>
          <dt>
            <span className="live-dot" aria-hidden="true" /> Media
          </dt>
          <dd>{mediaName}</dd>
        </div>
        <div>
          <dt>Props</dt>
          <dd>{snapshot.settings.props.find((p) => p.id === snapshot.activePropId)?.name ?? 'None'}</dd>
        </div>
        <div>
          <dt>Audio</dt>
          <dd>{snapshot.audio?.playing ? `Music: ${snapshot.audio.name}` : snapshot.share?.audio ? `Shared sound (${Math.round(snapshot.share.volume * 100)}%)` : 'None'}</dd>
        </div>
      </dl>
    </Section>
  );
}

/**
 * Cues for the band and singers: a note, with or without a countdown, shown only on the stage display, either as a
 * strip along the bottom or over the whole screen. Type one and show it now, or save it to use again.
 */
function StageCuesSection({ snapshot, dispatch }: { snapshot: AppSnapshot; dispatch: (action: AppAction) => void }): React.JSX.Element {
  const { stageCues, } = snapshot.settings;
  const showing = snapshot.stageCue;
  const [text, setText] = useState('');
  const [mode, setMode] = useState<CueMode>('bottom');
  const [minutes, setMinutes] = useState('');
  const [editId, setEditId] = useState<string | null>(null);
  const mins = minutes.trim() === '' ? null : Math.max(1, Math.round(Number(minutes)) || 1);
  const ready = text.trim() !== '' || mins !== null;
  const clear = (): void => {
    setText('');
    setMinutes('');
    setEditId(null);
  };

  return (
    <Section id="cues" title="STAGE CUES" label="Stage cues">
      {showing ? (
        <div className="cue-now" role="status">
          <span className="live-dot" aria-hidden="true" />
          <span className="grow">
            On stage ({showing.mode === 'full' ? 'full screen' : 'bottom'}): <strong>{showing.text || 'Countdown'}</strong>
            {showing.remainingMs !== null ? ` · ${formatCountdown(showing.remainingMs / 1000)}` : ''}
          </span>
          <button type="button" className="sm on" onClick={() => dispatch({ type: 'stagecue/show', id: null })}>
            Hide
          </button>
        </div>
      ) : null}
      <form
        className="cue-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) dispatch({ type: 'stagecue/now', text, mode, minutes: mins });
        }}
      >
        <input type="text" value={text} maxLength={120} onChange={(e) => setText(e.target.value)} placeholder="Note for the band, for example Repeat the chorus" aria-label="Cue text" />
        <div className="cue-row">
          <select value={mode} onChange={(e) => setMode(e.target.value as CueMode)} aria-label="Where on the stage display">
            <option value="bottom">Bottom strip</option>
            <option value="full">Full screen</option>
          </select>
          <input type="number" min={1} max={600} className="mini-input" value={minutes} onChange={(e) => setMinutes(e.target.value)} placeholder="min" aria-label="Countdown in minutes (optional)" />
          <span className="muted2">countdown</span>
        </div>
        <div className="cue-row">
          <button type="submit" className="sm primary" disabled={!ready}>
            Show on stage
          </button>
          <button
            type="button"
            className="sm"
            disabled={!ready}
            onClick={() => {
              dispatch({ type: 'stagecue/save', cue: { id: editId ?? '', text, mode, minutes: mins } });
              clear();
            }}
          >
            {editId ? 'Save changes' : 'Save'}
          </button>
          {editId || text !== '' || minutes !== '' ? (
            <button type="button" className="sm ghost" onClick={clear}>
              Clear
            </button>
          ) : null}
        </div>
        <p className="muted2">Only the band and singers see cues, on the stage display. The congregation never does.</p>
      </form>
      <ul className="prows">
        {stageCues.length === 0 ? <li className="prow muted2">No saved cues yet.</li> : null}
        {stageCues.map((c) => {
          const active = showing?.id === c.id;
          return (
            <li key={c.id} className="prow">
              <Icon name="bell" size={14} />
              <span className="grow">
                {c.text || 'Countdown'}
                <span className="muted2">
                  {' '}
                  · {c.mode === 'full' ? 'full screen' : 'bottom'}
                  {c.minutes !== null ? ` · ${c.minutes} min` : ''}
                </span>
              </span>
              <button type="button" className={active ? 'sm on' : 'sm'} aria-pressed={active} onClick={() => dispatch({ type: 'stagecue/show', id: active ? null : c.id })}>
                {active ? 'Hide' : 'Show'}
              </button>
              <button
                type="button"
                className="mini"
                aria-label={`Edit the cue ${c.text || 'countdown'}`}
                title="Edit"
                onClick={() => {
                  setText(c.text);
                  setMode(c.mode);
                  setMinutes(c.minutes === null ? '' : String(c.minutes));
                  setEditId(c.id);
                }}
              >
                <Icon name="edit" size={13} />
              </button>
              <button type="button" className="mini" aria-label={`Delete the cue ${c.text || 'countdown'}`} title="Delete" onClick={() => dispatch({ type: 'stagecue/delete', id: c.id })}>
                <Icon name="x" size={13} />
              </button>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

export function RightPanel(props: RightPanelProps): React.JSX.Element {
  return (
    <aside className="right" aria-label="Output and timers">
      <OutputSection snapshot={props.snapshot} />
      <StageSection snapshot={props.snapshot} />
      <StageCuesSection snapshot={props.snapshot} dispatch={props.dispatch} />
      <TimersSection {...props} />
      <LayersSection snapshot={props.snapshot} />
    </aside>
  );
}
