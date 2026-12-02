import { useEffect, useRef, useState } from 'react';
import type { DisplayMode } from '../../core/types';

const START_KEY = 'xp.clockStart';
const PLANNED_KEY = 'xp.plannedMinutes';

function readNumber(key: string): number | null {
  try {
    const n = Number(window.localStorage.getItem(key));
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

function writeValue(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Storage is a nicety; the clock still works for this session without it.
  }
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return [h, m, sec].map((n) => String(n).padStart(2, '0')).join(':');
}

/** Counts up from the first time something goes live, against a planned length. */
export function ServiceClock({ mode }: { mode: DisplayMode }): React.JSX.Element {
  const [start, setStart] = useState<number | null>(() => readNumber(START_KEY));
  const [plannedMin, setPlannedMin] = useState<number>(() => readNumber(PLANNED_KEY) ?? 70);
  const [now, setNow] = useState(() => Date.now());

  const modeRef = useRef(mode);
  const startRef = useRef(start);
  useEffect(() => {
    modeRef.current = mode;
    startRef.current = start;
  }, [mode, start]);

  // Ticks every second. The clock also starts by itself the first time a slide goes live.
  useEffect(() => {
    const id = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (modeRef.current === 'live' && startRef.current === null) {
        writeValue(START_KEY, String(t));
        startRef.current = t;
        setStart(t);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const elapsed = start === null ? 0 : (now - start) / 1000;
  const planned = plannedMin * 60;
  const ratio = Math.min(1, planned > 0 ? elapsed / planned : 0);

  return (
    <div className="clock" role="group" aria-label="Service clock">
      <div className="row spread">
        <span className="caption">Service clock</span>
        <label className="caption planned" title="Planned length of the service">
          <input
            type="number"
            min={1}
            max={600}
            value={plannedMin}
            aria-label="Planned length in minutes"
            onChange={(e) => {
              const n = Math.min(600, Math.max(1, Number(e.target.value) || 1));
              setPlannedMin(n);
              writeValue(PLANNED_KEY, String(n));
            }}
          />
          min
        </label>
      </div>
      <div className="row spread">
        <span className="clock-time" aria-live="off">
          {formatClock(elapsed)}
        </span>
        <span className="clock-planned">{formatClock(planned)}</span>
      </div>
      <div className="bar" aria-hidden="true">
        <span style={{ width: `${ratio * 100}%` }} />
      </div>
      <div className="row">
        <button
          type="button"
          className="small"
          onClick={() => {
            const t = Date.now();
            writeValue(START_KEY, String(t));
            setStart(t);
          }}
        >
          {start === null ? 'Start' : 'Restart'}
        </button>
        {start !== null ? (
          <button
            type="button"
            className="small"
            onClick={() => {
              writeValue(START_KEY, null);
              setStart(null);
            }}
          >
            Reset
          </button>
        ) : null}
      </div>
    </div>
  );
}
