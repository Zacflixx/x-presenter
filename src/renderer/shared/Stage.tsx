import { useLayoutEffect, useRef, useState } from 'react';
import type { SlideView } from '../../core/types';
import { FitText } from './FitText';
import type { FitResult } from './FitText';

interface StageProps {
  readonly view: SlideView;
  readonly onFit?: (result: FitResult | null) => void;
}

/**
 * The projector picture. It fills its parent, so the real projector window and the
 * operator previews use exactly the same layout and the same auto-fit.
 */
export function Stage({ view, onFit }: StageProps): React.JSX.Element {
  if (view.kind === 'blank') return <div className="stage stage-blank" />;
  if (view.kind === 'clear') return <div className="stage" />;
  if (view.kind === 'logo') {
    return (
      <div className="stage">
        <div className="stage-text">
          <FitText lines={['Welcome']} minPerHeight={0.05} maxPerHeight={0.2} onFit={onFit} />
        </div>
      </div>
    );
  }
  return (
    <div className="stage">
      <div className="stage-text">
        <FitText lines={view.lines} onFit={onFit} />
      </div>
    </div>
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
