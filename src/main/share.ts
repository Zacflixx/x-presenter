import { desktopCapturer, webContents } from 'electron';
import type { Session, WebFrameMain } from 'electron';
import { classifySource, sortSources } from '../core/share';
import type { ClassifyContext } from '../core/share';
import type { ShareSource, ShareState } from '../core/types';

const THUMBNAIL = { width: 320, height: 180 };

/** Lists the screens and windows that can be shared, with a small picture of each. */
export async function listShareSources(ctx: ClassifyContext): Promise<ShareSource[]> {
  const sources = await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: THUMBNAIL, fetchWindowIcons: false });
  const list = sources.map((s) =>
    classifySource(
      {
        id: s.id,
        name: s.name,
        thumbnail: s.thumbnail.isEmpty() ? null : `data:image/jpeg;base64,${s.thumbnail.toJPEG(60).toString('base64')}`
      },
      ctx
    )
  );
  return sortSources(list);
}

export interface ShareHandlerDeps {
  readonly getShare: () => ShareState | null;
  /** True for the projector window's page. Nothing else may capture the screen. */
  readonly isProjectorFrame: (frame: WebFrameMain | null) => boolean;
}

/**
 * Answers the projector page when it asks to capture the screen. Only the chosen source is ever handed over,
 * and only to the projector. With sound, the computer's audio is captured and muted on the computer itself
 * ("loopbackWithMute"), so the projector page can play it back at its own volume without an echo.
 */
export function installShareHandler(session: Session, deps: ShareHandlerDeps): void {
  session.setDisplayMediaRequestHandler(
    (request, callback) => {
      const share = deps.getShare();
      if (!share || !deps.isProjectorFrame(request.frame)) {
        callback({});
        return;
      }
      void desktopCapturer
        .getSources({ types: ['screen', 'window'] })
        .then((sources) => {
          const source = sources.find((s) => s.id === share.sourceId);
          if (!source) {
            callback({});
            return;
          }
          callback({ video: source, ...(request.audioRequested && share.audio ? { audio: 'loopbackWithMute' as const } : {}) });
        })
        .catch(() => callback({}));
    },
    { useSystemPicker: false }
  );
}

/** Finds the window a frame belongs to, for checking who is asking. */
export function webContentsOfFrame(frame: WebFrameMain | null): Electron.WebContents | null {
  return frame ? (webContents.fromFrame(frame) ?? null) : null;
}
