import { useEffect, useMemo, useState } from 'react';
import type { AppAction } from '../../core/ipc';
import { isDay, reportToCsv, reportToText } from '../../core/licence';
import type { ReportRow } from '../../core/licence';
import { todayIso } from '../../core/services';
import { Modal } from './Modal';

interface LicenceDialogProps {
  readonly showCredit: boolean;
  readonly dispatch: (action: AppAction) => void;
  readonly onClose: () => void;
}

type Preset = 'month' | 'quarter' | 'year' | 'custom';

function range(preset: Exclude<Preset, 'custom'>, now: Date): { from: string; to: string } {
  const to = todayIso(now);
  if (preset === 'month') return { from: todayIso(new Date(now.getFullYear(), now.getMonth(), 1)), to };
  if (preset === 'quarter') return { from: todayIso(new Date(now.getFullYear(), now.getMonth() - 2, 1)), to };
  return { from: todayIso(new Date(now.getFullYear(), 0, 1)), to };
}

function nice(day: string): string {
  const d = new Date(`${day}T12:00:00`);
  return Number.isNaN(d.getTime()) ? day : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Which songs were shown, for reporting to CCLI, and the switch for the credit line on the first slide. */
export function LicenceDialog({ showCredit, dispatch, onClose }: LicenceDialogProps): React.JSX.Element {
  const [preset, setPreset] = useState<Preset>('quarter');
  const initial = useMemo(() => range('quarter', new Date()), []);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [fetched, setRows] = useState<readonly ReportRow[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const choose = (next: Preset): void => {
    setPreset(next);
    if (next !== 'custom') {
      const r = range(next, new Date());
      setFrom(r.from);
      setTo(r.to);
    }
  };

  const valid = isDay(from) && isDay(to) && from <= to;
  const rows = valid ? fetched : [];

  useEffect(() => {
    if (!valid) return;
    let cancelled = false;
    void window.xp.getLicenceReport(from, to).then((r) => {
      if (!cancelled) setRows(r);
    });
    return () => {
      cancelled = true;
    };
  }, [from, to, valid]);

  const missing = rows?.filter((r) => r.ccli === null).length ?? 0;
  const empty = rows === null || rows.length === 0;

  const copy = (): void => {
    if (!rows) return;
    void navigator.clipboard
      .writeText(reportToText(rows))
      .then(() => setMessage('Copied. Paste it into a spreadsheet or the CCLI reporting form.'))
      .catch(() => setMessage('Copying was blocked. Use Save as CSV instead.'));
  };

  const save = (): void => {
    if (!rows) return;
    void window.xp.saveTextFile(`songs-shown-${from}-to-${to}.csv`, reportToCsv(rows)).then((ok) => setMessage(ok ? 'Saved.' : null));
  };

  return (
    <Modal title="Licence report" onClose={onClose} wide>
      <p className="muted2">
        X-Presenter notes each song the first time it goes live on a day. Use this list to report to CCLI (or whoever holds your church&apos;s licence). It cannot send anything for you. Songs are only noted from the time this
        version was installed.
      </p>

      <div className="row wrap">
        <label className="field">
          <span>Period</span>
          <select value={preset} onChange={(e) => choose(e.target.value as Preset)}>
            <option value="month">This month</option>
            <option value="quarter">Last 3 months</option>
            <option value="year">This year</option>
            <option value="custom">Choose dates</option>
          </select>
        </label>
        <label className="field">
          <span>From</span>
          <input type="date" value={from} onChange={(e) => { setPreset('custom'); setFrom(e.target.value); }} />
        </label>
        <label className="field">
          <span>To</span>
          <input type="date" value={to} onChange={(e) => { setPreset('custom'); setTo(e.target.value); }} />
        </label>
      </div>

      <div className="licence-scroll">
        {rows === null ? (
          <p className="muted2">Looking...</p>
        ) : rows.length === 0 ? (
          <p className="muted2">{from > to ? 'The start date is after the end date.' : 'No songs were shown in this period.'}</p>
        ) : (
          <table className="licence-table">
            <thead>
              <tr>
                <th scope="col">Song</th>
                <th scope="col">Writer</th>
                <th scope="col">CCLI no.</th>
                <th scope="col">Days</th>
                <th scope="col">Last shown</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.ccli ?? ''}|${r.title}`}>
                  <td>{r.title}</td>
                  <td>{r.writer ?? ''}</td>
                  <td className={r.ccli ? '' : 'missing'}>{r.ccli ?? 'missing'}</td>
                  <td className="num">{r.days}</td>
                  <td>{nice(r.lastShown)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {missing > 0 ? (
        <p className="missing" role="status">
          {missing} {missing === 1 ? 'song has' : 'songs have'} no CCLI number. Add it in the song editor (Edit song) so it is ready next time.
        </p>
      ) : null}

      <div className="row wrap">
        <button type="button" onClick={copy} disabled={empty}>
          Copy list
        </button>
        <button type="button" onClick={save} disabled={empty}>
          Save as CSV...
        </button>
        <span className="muted2" role="status">
          {message ?? ''}
        </span>
      </div>

      <h3 className="sub">Credit line on screen</h3>
      <label className="row">
        <input type="checkbox" checked={showCredit} onChange={(e) => dispatch({ type: 'settings/credit', show: e.target.checked })} />
        <span>Show the writer, copyright and CCLI number in small print on the first slide of each song</span>
      </label>

      <div className="row end">
        <button type="button" className="primary" onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  );
}
