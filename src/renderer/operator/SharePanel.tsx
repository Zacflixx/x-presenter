import { useCallback, useEffect, useState } from 'react';
import type { AppAction } from '../../core/ipc';
import type { AppSnapshot, ShareSource } from '../../core/types';
import { Icon } from './Icons';

interface SharePanelProps {
  readonly snapshot: AppSnapshot;
  readonly dispatch: (action: AppAction) => void;
}

/** Choose a screen or window to show on the projector, with or without the computer's sound. */
export function SharePanel({ snapshot, dispatch }: SharePanelProps): React.JSX.Element {
  const { share, projector, operator } = snapshot;
  const [sources, setSources] = useState<ShareSource[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [audio, setAudio] = useState(true);

  const refresh = useCallback((): void => {
    setSources(null);
    void window.xp.listShareSources().then(setSources);
  }, []);

  // The list is read when the tab opens (it is only a snapshot of what is on each screen right now).
  useEffect(() => {
    let cancelled = false;
    void window.xp.listShareSources().then((list) => {
      if (!cancelled) setSources(list);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const chosen = sources?.find((s) => s.id === picked && s.usable) ?? null;
  const showing = operator.mode === 'share';

  return (
    <div className="share-panel">
      <div className="share-controls">
        {share ? (
          <>
            <div className="share-now" role="status">
              <span className={showing ? 'live-dot' : 'live-dot off'} aria-hidden="true" /> {showing ? 'On screen' : 'Ready'}: <strong>{share.name}</strong>
            </div>
            <div className="row">
              <button type="button" className={showing ? 'sm on' : 'sm primary'} onClick={() => dispatch({ type: 'share/toggle' })}>
                {showing ? 'Hide' : 'Show on screen'} <kbd>S</kbd>
              </button>
              <button type="button" className="sm" onClick={() => dispatch({ type: 'share/stop' })}>
                Stop sharing
              </button>
            </div>
            <label className="row share-audio">
              <input type="checkbox" checked={share.audio} onChange={(e) => dispatch({ type: 'share/audio', audio: e.target.checked })} />
              <span>Computer sound</span>
            </label>
            <label className="row share-volume">
              <span className="muted2">Volume</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(share.volume * 100)}
                disabled={!share.audio}
                aria-label="Volume of the shared sound"
                onChange={(e) => dispatch({ type: 'share/volume', volume: Number(e.target.value) / 100 })}
              />
              <span className="muted2">{Math.round(share.volume * 100)}%</span>
            </label>
          </>
        ) : (
          <>
            <div className="share-now muted2">Choose a screen or window, then start sharing.</div>
            <label className="row share-audio">
              <input type="checkbox" checked={audio} onChange={(e) => setAudio(e.target.checked)} />
              <span>Share the computer's sound too</span>
            </label>
            <div className="row">
              <button
                type="button"
                className="sm primary"
                disabled={!chosen}
                onClick={() => chosen && dispatch({ type: 'share/start', sourceId: chosen.id, name: chosen.name, audio })}
              >
                Start sharing
              </button>
              <button type="button" className="sm" onClick={refresh}>
                Refresh
              </button>
            </div>
          </>
        )}
        <div className="muted2 share-hint">
          {!projector.open
            ? 'Open the projector to show it.'
            : 'Blank, Logo and Clear always cover it. A Chrome tab shares as the whole Chrome window: drag the tab out into its own window first.'}
        </div>
      </div>

      <ul className="bin-items share-list" aria-label="Screens and windows you can share">
        {sources === null ? <li className="bin-hint muted2">Looking for screens and windows...</li> : null}
        {sources?.length === 0 ? <li className="bin-hint muted2">Nothing to share was found.</li> : null}
        {sources?.map((s) => {
          const active = share?.sourceId === s.id;
          return (
            <li key={s.id}>
              <button
                type="button"
                className={active || picked === s.id ? 'bin-item on' : 'bin-item'}
                disabled={!s.usable || share !== null}
                title={s.reason ?? (share ? 'Stop the current share to choose another.' : s.name)}
                aria-pressed={picked === s.id}
                onClick={() => setPicked(s.id)}
              >
                <span className="bin-thumb" style={s.thumbnail ? { backgroundImage: `url("${s.thumbnail}")` } : undefined}>
                  {s.thumbnail ? null : <Icon name={s.kind === 'screen' ? 'monitor' : 'tv'} size={20} />}
                  <span className="play-badge" aria-hidden="true">
                    {s.kind === 'screen' ? 'Screen' : 'Window'}
                  </span>
                </span>
                <span className="bin-name">{s.name}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
