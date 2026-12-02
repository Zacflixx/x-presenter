import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { SlideView } from '../../core/types';
import { Stage } from '../shared/Stage';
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

  return (
    <div className="projector">
      <Stage view={view} />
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
