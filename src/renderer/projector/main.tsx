import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { SlideView } from '../../core/types';
import { FitText } from '../shared/FitText';
import '../styles.css';

function ProjectorApp(): React.JSX.Element {
  const [view, setView] = useState<SlideView>({ kind: 'logo' });

  useEffect(() => {
    let cancelled = false;
    void window.xp.getProjectorView().then((v) => {
      if (!cancelled) setView(v);
    });
    const off = window.xp.onProjectorView(setView);
    return () => {
      cancelled = true;
      off();
    };
  }, []);

  if (view.kind === 'blank') return <div className="projector projector-blank" aria-hidden="true" />;
  if (view.kind === 'logo') {
    return (
      <div className="projector">
        <FitText lines={['Welcome']} maxFontPx={220} />
      </div>
    );
  }
  return (
    <div className="projector">
      <FitText lines={view.lines} />
    </div>
  );
}

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <ProjectorApp />
    </StrictMode>
  );
}
