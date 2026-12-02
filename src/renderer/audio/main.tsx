import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { AudioStatus } from '../../core/types';
import { mediaUrl } from '../shared/Stage';

const FADE_IN_MS = 600;
const FADE_OUT_MS = 1200;
const TICK_MS = 40;

/**
 * The hidden background-music player. It has no window of its own: it just plays what the app tells it to.
 * Starting fades the sound in, pausing or stopping fades it out, and a track that cannot play is reported.
 */
function AudioPlayer(): null {
  const [status, setStatus] = useState<AudioStatus>({ audio: null, device: null });
  const elRef = useRef<HTMLAudioElement | null>(null);
  const seen = useRef<{ file: string | null; nonce: number; playing: boolean }>({ file: null, nonce: 0, playing: false });
  const gain = useRef(0); // 0 to 1, moved by the fades
  const targetGain = useRef(0);
  const afterFade = useRef<(() => void) | null>(null);
  const volume = useRef(0.7);

  useEffect(() => {
    const el = new Audio();
    el.preload = 'auto';
    elRef.current = el;
    Object.defineProperty(window, '__xpAudioElement', { value: el, configurable: true });
    const apply = (): void => {
      el.volume = Math.min(1, Math.max(0, gain.current * volume.current));
    };
    const tick = window.setInterval(() => {
      const target = targetGain.current;
      if (gain.current === target) return;
      const duration = target > gain.current ? FADE_IN_MS : FADE_OUT_MS;
      const step = TICK_MS / duration;
      gain.current = target > gain.current ? Math.min(target, gain.current + step) : Math.max(target, gain.current - step);
      apply();
      if (gain.current === target && afterFade.current) {
        const done = afterFade.current;
        afterFade.current = null;
        done();
      }
    }, TICK_MS);
    const progress = window.setInterval(() => {
      if (!el.paused) window.xp.reportAudioProgress(Math.round(el.currentTime * 1000), Math.round((el.duration || 0) * 1000));
    }, 500);
    el.addEventListener('ended', () => window.xp.dispatch({ type: 'audio/ended', reason: null }));
    el.addEventListener('error', () => {
      if (el.src !== '' && el.currentSrc !== '') window.xp.dispatch({ type: 'audio/ended', reason: 'That track could not be played.' });
    });
    void window.xp.getAudioStatus().then(setStatus);
    const off = window.xp.onAudioStatus(setStatus);
    return () => {
      off();
      window.clearInterval(tick);
      window.clearInterval(progress);
      el.pause();
    };
  }, []);

  // React to what the app says: a new track, a restart, play or pause, volume, loop and the output device.
  useEffect(() => {
    const el = elRef.current;
    if (!el) return;
    const audio = status.audio;
    const prev = seen.current;
    const apply = (): void => {
      el.volume = Math.min(1, Math.max(0, gain.current * volume.current));
    };
    const fadeInAndPlay = (): void => {
      afterFade.current = null;
      targetGain.current = 1;
      void el.play().catch(() => window.xp.dispatch({ type: 'audio/ended', reason: 'That track could not be played.' }));
    };
    const fadeOutThen = (then: () => void): void => {
      targetGain.current = 0;
      afterFade.current = then;
      if (el.paused) {
        gain.current = 0;
        afterFade.current = null;
        then();
      }
    };

    if (!audio) {
      fadeOutThen(() => {
        el.pause();
        el.removeAttribute('src');
        el.load();
      });
      seen.current = { file: null, nonce: 0, playing: false };
      return;
    }

    volume.current = audio.volume;
    el.loop = audio.loop;
    apply();

    const trackChanged = audio.file !== prev.file;
    const restarted = audio.nonce !== prev.nonce;
    if (trackChanged) {
      el.src = mediaUrl(audio.file);
      el.load();
      gain.current = 0;
    }
    if (trackChanged || restarted) {
      if (audio.playing) {
        el.currentTime = 0;
        gain.current = trackChanged ? 0 : gain.current;
        fadeInAndPlay();
      } else {
        // Stopped: fade out, then go back to the start of the track.
        fadeOutThen(() => {
          el.pause();
          el.currentTime = 0;
          window.xp.reportAudioProgress(0, Math.round((el.duration || 0) * 1000));
        });
      }
    } else if (audio.playing !== prev.playing) {
      if (audio.playing) fadeInAndPlay();
      else fadeOutThen(() => el.pause());
    }
    seen.current = { file: audio.file, nonce: audio.nonce, playing: audio.playing };
  }, [status.audio]);

  // Output device. An unknown device falls back to the computer's default.
  useEffect(() => {
    const el = elRef.current as (HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> }) | null;
    if (!el?.setSinkId) return;
    void el.setSinkId(status.device ?? '').catch(() => el.setSinkId?.('').catch(() => undefined));
  }, [status.device]);

  return null;
}

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <AudioPlayer />
    </StrictMode>
  );
}