import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

interface ErrorBoundaryProps {
  readonly children: ReactNode;
  /** What to show while the page is broken. */
  readonly fallback: (retry: () => void) => ReactNode;
  /**
   * If set, the page tries again by itself after this many milliseconds (for the projector, which nobody is watching).
   * After a few failed tries in a row it reloads the whole page.
   */
  readonly autoRetryMs?: number;
}

interface ErrorBoundaryState {
  readonly failed: boolean;
}

const MAX_QUICK_RETRIES = 3;

/** Stops one broken component from blanking the whole window. */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { failed: false };
  private retries = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Page error', error, info.componentStack);
    const delay = this.props.autoRetryMs;
    if (delay === undefined) return;
    this.timer = setTimeout(() => {
      this.retries++;
      if (this.retries > MAX_QUICK_RETRIES) window.location.reload();
      else this.setState({ failed: false });
    }, delay);
  }

  override componentWillUnmount(): void {
    if (this.timer) clearTimeout(this.timer);
  }

  private readonly retry = (): void => {
    this.setState({ failed: false });
  };

  override render(): ReactNode {
    return this.state.failed ? this.props.fallback(this.retry) : this.props.children;
  }
}
