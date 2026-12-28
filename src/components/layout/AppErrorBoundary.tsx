import { Component, type ReactNode } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { isChunkLoadFailure } from '@/lib/chunkLoadError';
import { logStorage } from '@/lib/logStorage';
import { PwaUpdatePrompt } from './PwaUpdateBanner';

const GENERIC_EXPLANATION =
  'The app hit an unexpected display error. Your saved run is safe — reload to try again.';

const STALE_CHUNK_EXPLANATION =
  'The app was updated while open, so part of it could not load. Your saved run is safe — reload to get the update.';

export interface AppErrorFallbackProps {
  readonly message: string;
  readonly onReload: () => void;
}

/**
 * Recovery screen shown if the root React tree throws during render, preventing
 * a silent blank screen on mobile PWAs while keeping the saved run untouched.
 */
export function AppErrorFallback({ message, onReload }: AppErrorFallbackProps) {
  return (
    <div
      data-testid="app-error-fallback"
      className="flex h-full w-full items-center justify-center bg-background p-6 text-foreground"
    >
      <div className="flex w-full max-w-md flex-col gap-3 rounded-xl border border-border bg-card p-5 shadow-lg">
        <div className="flex items-center gap-2">
          <StatusBadge tone="danger">Recovery</StatusBadge>
          <h1 className="text-title font-semibold text-foreground">Unable to render screen</h1>
        </div>
        <p className="text-body text-muted-foreground">
          {isChunkLoadFailure(message) ? STALE_CHUNK_EXPLANATION : GENERIC_EXPLANATION}
        </p>
        <p
          data-testid="app-error-message"
          className="rounded-md border border-border bg-muted/40 p-2 font-mono text-label break-words text-foreground"
        >
          {message}
        </p>
        <div className="flex justify-end">
          <ActionButton variant="default" onClick={onReload}>
            Reload app
          </ActionButton>
        </div>
      </div>
      <PwaUpdatePrompt />
    </div>
  );
}

export interface AppErrorBoundaryProps {
  readonly children: ReactNode;
  readonly onReload?: () => void;
}

interface AppErrorBoundaryState {
  readonly errorMessage: string | null;
}

/** Top-level error boundary so an uncaught render exception shows recovery UI instead of a blank screen. */
export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  override state: AppErrorBoundaryState = { errorMessage: null };

  static getDerivedStateFromError(error: unknown): AppErrorBoundaryState {
    const message = error instanceof Error && error.message !== '' ? error.message : String(error);
    return { errorMessage: message };
  }

  override componentDidCatch(error: Error): void {
    logStorage.recordError(`App render error: ${error.message}`, 'error');
  }

  override render(): ReactNode {
    if (this.state.errorMessage !== null) {
      const reload = this.props.onReload ?? (() => window.location.reload());
      return <AppErrorFallback message={this.state.errorMessage} onReload={reload} />;
    }
    return this.props.children;
  }
}
