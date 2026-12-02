import { useEffect, useState } from 'react';
import type { AppAction, AudioProgress } from '../../core/ipc';
import { formatClock } from '../../core/timers';
import type { AppSnapshot, AudioDevice } from '../../core/types';
import { Icon } from './Icons';

interface AudioPanelProps {
  readonly snapshot: AppSnapshot;
  readonly dispatch: (action: AppAction) => void;
}

function minutes(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Background music played on this computer: pick a track, fade it in and out, loop it, and choose where it comes out. */
export function AudioPanel({ snapshot, dispatch }: AudioPanelProps): React.JSX.Element {
  const { audio, settings } = snapshot;
  const tracks = settings.media.filter((m) => m.kind === 'audio');
  const [devices, setDevices] = useState<AudioDevice[] | null>(null);
  const [progress, setProgress] = useState<AudioProgress>({ positionMs: 0, durationMs: 0 });
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void window.xp.listAudioDevices().then((list) => {
      if (!cancelled) setDevices(list);
    });
    const off = window.xp.onAudioProgress(setProgress);
    return () => {
      cancelled = true;
      off();
    };
  }, []);

  const saved = settings.audioDevice;
  const known = saved !== null && (devices ?? []).some((d) => d.id === saved.id);
  const duration = audio && audio.durationMs > 0 ? audio.durationMs : progress.durationMs;
  const position = audio ? Math.min(progress.positionMs, duration || progress.positionMs) : 0;

  const importTrack = (): void => {
    void window.xp.pickAudio().then((ref) => {
      if (ref) setNotice(`Imported "${ref.name}".`);
    });
  };

  return (
    <div className="share-panel">
      <div className="share-controls audio-controls">
        <div className="row spread share-now" role="status">
          {audio ? (
            <span>
              <span className={audio.playing ? 'live-dot' : 'live-dot off'} aria-hidden="true" /> {audio.playing ? 'Playing' : 'Paused'}: <strong>{audio.name}</strong>
            </span>
          ) : (
            <span className="muted2">No track playing. Click a track to start it.</span>
          )}
          <span className="muted2 time-small">
            {minutes(position)} / {minutes(duration)}
          </span>
        </div>
        <span className="bar wide" aria-hidden="true">
          <span style={{ width: `${duration > 0 ? Math.min(100, (position / duration) * 100) : 0}%` }} />
        </span>
        <div className="row">
          <button type="button" className="sm primary" disabled={!audio} onClick={() => dispatch({ type: 'audio/toggle' })} aria-label={audio?.playing ? 'Pause' : 'Play'}>
            {audio?.playing ? 'Pause' : 'Play'}
          </button>
          <button type="button" className="sm" disabled={!audio} onClick={() => dispatch({ type: 'audio/stop' })}>
            Stop (fade out)
          </button>
          <label className="row share-audio">
            <input type="checkbox" checked={audio?.loop ?? false} disabled={!audio} onChange={(e) => dispatch({ type: 'audio/loop', loop: e.target.checked })} />
            <span>Repeat</span>
          </label>
          <label className="row share-volume grow">
            <span className="muted2">Vol</span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round((audio?.volume ?? 0.7) * 100)}
              disabled={!audio}
              aria-label="Music volume"
              onChange={(e) => dispatch({ type: 'audio/volume', volume: Number(e.target.value) / 100 })}
            />
            <span className="muted2">{Math.round((audio?.volume ?? 0.7) * 100)}%</span>
          </label>
        </div>
        <label className="row">
          <span className="muted2">Output</span>
          <select
            className="grow"
            aria-label="Where the sound comes out"
            value={saved?.id ?? ''}
            onChange={(e) => {
              const device = (devices ?? []).find((d) => d.id === e.target.value);
              dispatch({ type: 'audio/device', device: device ? { id: device.id, label: device.label } : null });
            }}
          >
            <option value="">Computer default</option>
            {saved && !known ? <option value={saved.id}>{saved.label} (not found)</option> : null}
            {(devices ?? [])
              .filter((d) => d.id !== 'default' && d.id !== 'communications')
              .map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label || 'Speakers'}
                </option>
              ))}
          </select>
        </label>
      </div>
      <ul className="bin-items share-list" aria-label="Tracks">
        {tracks.map((t) => (
          <li key={t.file} className="has-remove">
            <button
              type="button"
              className={audio?.file === t.file ? 'bin-item on' : 'bin-item'}
              aria-label={`Play ${t.name}`}
              onClick={() => dispatch({ type: 'audio/play', file: t.file })}
            >
              <span className="bin-thumb track-tile">
                <Icon name="note" size={22} />
                <span className="play-badge" aria-hidden="true">
                  {minutes(t.durationMs ?? 0)}
                </span>
              </span>
              <span className="bin-name">{t.name}</span>
            </button>
            <button type="button" className="bin-remove" aria-label={`Remove ${t.name}`} title="Remove from the bin" onClick={() => dispatch({ type: 'media/remove', file: t.file })}>
              <Icon name="x" size={12} />
            </button>
          </li>
        ))}
        <li>
          <button type="button" className="bin-item import" onClick={importTrack}>
            <span className="bin-thumb add">
              <Icon name="plus" size={20} />
            </span>
            <span className="bin-name">Import track...</span>
          </button>
        </li>
        <li className="bin-hint muted2">
          {notice ?? 'The output you choose is also used for shared screen sound. Make sure you have the right to play any music in a service.'}
        </li>
      </ul>
      <span className="visually-hidden" role="status">
        {audio ? `${audio.name}, ${formatClock(position / 1000)}` : ''}
      </span>
    </div>
  );
}
