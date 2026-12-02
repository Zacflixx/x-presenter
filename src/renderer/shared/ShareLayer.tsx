import { useCallback, useEffect, useRef } from 'react';
import type { ShareStatus } from '../../core/types';

interface ShareLayerProps {
  readonly status: ShareStatus;
}

/**
 * Runs the shared screen or window on the projector. The capture keeps running while the share is hidden behind
 * blank, logo or clear, so taking it back is instant. The sound is only audible while the share is on screen.
 * If the capture ends (the window was closed, or it could not start) the operator is told and the slides come back.
 */
export function ShareLayer({ status }: ShareLayerProps): React.JSX.Element | null {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const share = status.share;
  const sourceId = share?.sourceId ?? null;
  const startedAt = share?.startedAt ?? null;
  const wantsAudio = share?.audio ?? false;

  const stop = useCallback((): void => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const begin = useCallback(
    async (audio: boolean): Promise<void> => {
      stop();
      try {
        // The captured sound is played back by this same page, so the capture would hear itself and echo.
        // Echo cancellation removes that copy. (Measured: without it a short beep rings on for about two seconds.)
        const stream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: audio ? { echoCancellation: true, noiseSuppression: false, autoGainControl: false } : false
        });
        streamRef.current = stream;
        const video = stream.getVideoTracks()[0];
        video?.addEventListener('ended', () => {
          stop();
          window.xp.dispatch({ type: 'share/ended', reason: 'The shared screen or window closed, so the slides are back.' });
        });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => undefined);
        }
      } catch (error) {
        stop();
        // Say what the browser reported (for example NotAllowedError or NotReadableError) so the cause can be found.
        const why = error instanceof Error && error.name !== '' ? ` (${error.name}${error.message ? `: ${error.message.slice(0, 120)}` : ''})` : '';
        window.xp.dispatch({ type: 'share/ended', reason: `The screen or window could not be shared${why}, so the slides are back.` });
      }
    },
    [stop]
  );

  // A new share (or a different source) opens a fresh capture. No share closes it.
  useEffect(() => {
    if (sourceId === null) {
      stop();
      return;
    }
    void begin(wantsAudio);
    return stop;
    // `wantsAudio` is read when the capture starts; changing it later is handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceId, startedAt, begin, stop]);

  // Sound switched on after the capture started without it: reopen the capture with sound.
  useEffect(() => {
    const stream = streamRef.current;
    if (wantsAudio && stream && stream.getAudioTracks().length === 0) void begin(true);
  }, [wantsAudio, begin]);

  // The shared sound comes out of the device chosen in the Audio tab (an unknown device falls back to the default).
  const device = status.outputDevice;
  useEffect(() => {
    const video = videoRef.current as (HTMLVideoElement & { setSinkId?: (id: string) => Promise<void> }) | null;
    if (!video?.setSinkId) return;
    void video.setSinkId(device ?? '').catch(() => video.setSinkId?.('').catch(() => undefined));
  }, [device, startedAt]);

  // Volume and mute follow the controls. Sound is silent unless the share is the picture on screen.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = share?.volume ?? 0;
    video.muted = !(status.showing && wantsAudio);
  }, [share?.volume, status.showing, wantsAudio]);

  if (!share) return null;
  return <video ref={videoRef} className={status.showing ? 'share-video showing' : 'share-video'} autoPlay playsInline aria-hidden="true" />;
}
