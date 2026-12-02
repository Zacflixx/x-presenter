import { useLayoutEffect, useRef, useState } from 'react';
import type { PropView, SlideView, StageStyle } from '../../core/types';
import { FitText } from './FitText';
import type { FitResult } from './FitText';

/** Address of a picture in the app's media folder (served by the main process). */
export function mediaUrl(file: string): string {
  // In a browser (the web display) the same files come from the remote server, with the same secret.
  if (location.protocol === 'http:' || location.protocol === 'https:') {
    return `/media/${encodeURIComponent(file)}${location.search}`;
  }
  return `xp-media://media/${encodeURIComponent(file)}`;
}

interface StageProps {
  readonly view: SlideView;
  readonly onFit?: (result: FitResult | null) => void;
  /** Play looping video backgrounds. Only the real projector does; previews show the poster frame. */
  readonly animate?: boolean;
}

/** The background layers: colour or gradient, an optional picture, and the dark layer that keeps text readable. */
export function Backdrop({ style, playVideo = false }: { style: StageStyle; playVideo?: boolean }): React.JSX.Element {
  return (
    <>
      {style.image ? <div className="stage-image" style={{ backgroundImage: `url("${mediaUrl(style.image)}")` }} /> : null}
      {style.video && playVideo ? (
        // If the video cannot play, it hides itself and the poster frame underneath stays.
        <video
          className="stage-video"
          src={mediaUrl(style.video)}
          autoPlay
          loop
          muted
          playsInline
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
      ) : null}
      {style.overlay > 0 ? <div className="stage-overlay" style={{ opacity: style.overlay }} /> : null}
    </>
  );
}

/** A name bar or a logo drawn over the slide. Sizes follow the screen, so it looks the same on any projector. */
function PropBox({ prop }: { prop: PropView }): React.JSX.Element {
  if (prop.kind === 'logo') {
    return (
      <div className={`prop prop-logo pos-${prop.position}`} style={{ width: `cqw` }}>
        {prop.image ? <img src={mediaUrl(prop.image)} alt="" /> : null}
      </div>
    );
  }
  return (
    <div className={`prop prop-text pos-${prop.position}`} style={{ maxWidth: `cqw` }}>
      {prop.title ? <div className="prop-title">{prop.title}</div> : null}
      {prop.subtitle ? <div className="prop-subtitle">{prop.subtitle}</div> : null}
    </div>
  );
}

function Frame({
  style,
  message,
  prop,
  animate,
  credit = null,
  fillImage = null,
  children
}: {
  style: StageStyle;
  message: string | null;
  prop: PropView | null;
  animate: boolean;
  credit?: string | null;
  /** A picture that fills the whole screen (an imported picture slide). */
  fillImage?: string | null;
  children?: React.ReactNode;
}): React.JSX.Element {
  const dark = style.textColor !== '#ffffff';
  return (
    <div
      className="stage"
      style={{ background: style.base, color: style.textColor, ['--stage-shadow' as string]: dark ? 'none' : '0 2px 12px rgba(0, 0, 0, 0.35)' }}
    >
      <Backdrop style={style} playVideo={animate} />
      {fillImage ? <img className="stage-fill" src={mediaUrl(fillImage)} alt="" /> : null}
      <div className="stage-content">{children}</div>
      {prop ? <PropBox prop={prop} /> : null}
      {credit ? <div className="stage-credit">{credit}</div> : null}
      {message ? <div className="stage-message">{message}</div> : null}
    </div>
  );
}
function TextWithPicture({
  lines,
  image,
  onFit,
  logo
}: {
  lines: readonly string[];
  image: string | null;
  onFit?: (r: FitResult | null) => void;
  logo?: boolean;
}): React.JSX.Element {
  const fit = logo ? { minPerHeight: 0.05, maxPerHeight: 0.2 } : {};
  if (!image) {
    return (
      <div className="stage-text">
        <FitText lines={lines} {...fit} onFit={onFit} />
      </div>
    );
  }
  return (
    <div className="welcome">
      <img className="welcome-img" src={mediaUrl(image)} alt="" />
      <div className="welcome-text">
        <FitText lines={lines} minPerHeight={0.04} maxPerHeight={0.12} onFit={onFit} />
      </div>
    </div>
  );
}

/**
 * The projector picture. It fills its parent, so the real projector window and the
 * operator previews use exactly the same layout and the same auto-fit.
 */
export function Stage({ view, onFit, animate = false }: StageProps): React.JSX.Element {
  if (view.kind === 'blank') return <div className="stage stage-blank" />;
  // On the real projector the live picture is drawn on top by the share layer. Elsewhere this card says what is being shared.
  if (view.kind === 'share') {
    return animate ? (
      <div className="stage stage-blank" />
    ) : (
      <div className="stage stage-share">
        <span>Sharing</span>
        <strong>{view.name}</strong>
        <span>{view.audio ? 'with computer sound' : 'picture only'}</span>
      </div>
    );
  }
  if (view.kind === 'clear') return <Frame style={view.style} message={view.message} prop={view.prop} animate={animate} />;
  if (view.kind === 'logo') {
    return (
      <Frame style={view.style} message={view.message} prop={view.prop} animate={animate}>
        <TextWithPicture lines={view.lines} image={view.image} onFit={onFit} logo />
      </Frame>
    );
  }
  if (view.fill === true && view.image) {
    return <Frame style={view.style} message={view.message} prop={view.prop} animate={animate} fillImage={view.image} />;
  }
  return (
    <Frame style={view.style} message={view.message} prop={view.prop} animate={animate} credit={view.credit ?? null}>
      <TextWithPicture lines={view.lines} image={view.image} onFit={onFit} />
    </Frame>
  );
}

const LOGICAL_WIDTH = 1920;
const LOGICAL_HEIGHT = 1080;

/** The stage drawn at 1920 x 1080 and scaled down to fit a preview box, like a thumbnail of the real screen. */
export function ScaledStage({ view, onFit }: StageProps): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.25);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = (): void => setScale(el.clientWidth / LOGICAL_WIDTH);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className="scaled">
      <div
        className="scaled-inner"
        style={{ width: LOGICAL_WIDTH, height: LOGICAL_HEIGHT, transform: `scale(${scale})` }}
      >
        <Stage view={view} onFit={onFit} />
      </div>
    </div>
  );
}

