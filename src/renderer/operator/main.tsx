import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles.css';
import { ErrorBoundary } from '../shared/ErrorBoundary';
import { App } from './App';

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <ErrorBoundary
        fallback={(retry) => (
          <div className="crash" role="alert">
            <h1>Something went wrong in this window</h1>
            <p>Your songs and services are safe. The projector is not affected.</p>
            <div className="row">
              <button type="button" className="primary" onClick={() => window.location.reload()}>
                Reload this window
              </button>
              <button type="button" onClick={retry}>
                Try again
              </button>
            </div>
          </div>
        )}
      >
        <App />
      </ErrorBoundary>
    </StrictMode>
  );
}
