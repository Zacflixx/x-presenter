import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { ShareStatus, SlideView } from '../../core/types';
import { ErrorBoundary } from '../shared/ErrorBoundary';
import { ShareLayer } from '../shared/ShareLayer';
import { Stage } from '../shared/Stage';
import '../styles.css';

function ProjectorApp(): React.JSX.Element {
  // Black until the first picture arrives (a few milliseconds), never a flash of the wrong slide.
  const [view, setView] = useState<SlideView>({ kind: 'blank' });
  const [share, setShare] = useState<ShareStatus>({ share: null, showing: false, outputDevice: null });

  useEffect(() => {
    let cancelled = false;
    void window.xp.getProjectorView().then((v) => {
      if (!cancelled) setView(v);
    });
    void window.xp.getShareStatus().then((s) => {
      if (!cancelled) setShare(s);
    });
    const off = window.xp.onProjectorView(setView);
    const offShare = window.xp.onShareStatus(setShare);
    return () => {
      cancelled = true;
      off();
      offShare();
    };
  }, []);

  return (
    <div className="projector">
      <Stage view={view} animate />
      <ShareLayer status={share} />
    </div>
  );
}

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      {/* If anything breaks, show black and try again by itself: nobody is watching this window. */}
      <ErrorBoundary autoRetryMs={600} fallback={() => <div className="projector projector-black" />}>
        <ProjectorApp />
      </ErrorBoundary>
    </StrictMode>
  );
}
