import { Component, type ReactNode } from 'react';
import { ActionButton } from '@/components/elements/ActionButton';
import { StatusBadge } from '@/components/elements/StatusBadge';
import { logStorage } from '@/lib/logStorage';
import { SettingsGroup } from './SettingsGroup';

export interface PyBotEditorErrorFallbackProps {
  readonly label?: string;
  readonly message: string;
  readonly onRetry: () => void;
}

/**
 * Inline recovery card shown inside the PyBot drawer tab if the Python code
 * editor or source panel throws, keeping the rest of the game playable.
 */
export function PyBotEditorErrorFallback({
  label = 'Python Code Editor',
  message,
  onRetry,
}: PyBotEditorErrorFallbackProps) {
  return (
    <SettingsGroup label={label}>
      <div data-testid="pybot-editor-error-fallback" className="space-y-2 text-xs">
        <div className="flex items-center gap-2">
          <StatusBadge tone="danger" compact>
            Editor error
          </StatusBadge>
          <span className="font-medium text-foreground">
            The Python editor hit an unexpected error.
          </span>
        </div>
        <p className="text-muted-foreground">
          Your scripts and saved run are safe. Retry to reload the editor without leaving your game.
        </p>
        <p
          data-testid="pybot-editor-error-message"
          className="rounded-md border border-border bg-muted/40 p-2 font-mono text-label break-words text-foreground"
        >
          {message}
        </p>
        <div className="flex justify-end">
          <ActionButton type="button" variant="secondary" size="sm" onClick={onRetry}>
            Retry editor
          </ActionButton>
        </div>
      </div>
    </SettingsGroup>
  );
}

export interface PyBotEditorErrorBoundaryProps {
  readonly children: ReactNode;
  readonly label?: string;
  /** Changing `resetKey` (e.g. selecting another script) clears a caught editor error automatically. */
  readonly resetKey?: string;
}

interface PyBotEditorErrorBoundaryState {
  readonly errorMessage: string | null;
}

/** Scoped error boundary around the in-game Python code editor so editor failures stay isolated. */
export class PyBotEditorErrorBoundary extends Component<
  PyBotEditorErrorBoundaryProps,
  PyBotEditorErrorBoundaryState
> {
  override state: PyBotEditorErrorBoundaryState = { errorMessage: null };

  static getDerivedStateFromError(error: unknown): PyBotEditorErrorBoundaryState {
    const message = error instanceof Error && error.message !== '' ? error.message : String(error);
    return { errorMessage: message };
  }

  override componentDidCatch(error: Error): void {
    logStorage.recordError(`PyBot editor render error: ${error.message}`, 'error');
  }

  override componentDidUpdate(prevProps: PyBotEditorErrorBoundaryProps): void {
    if (prevProps.resetKey !== this.props.resetKey && this.state.errorMessage !== null) {
      this.setState({ errorMessage: null });
    }
  }

  private readonly handleRetry = (): void => {
    this.setState({ errorMessage: null });
  };

  override render(): ReactNode {
    if (this.state.errorMessage !== null) {
      return (
        <PyBotEditorErrorFallback
          label={this.props.label}
          message={this.state.errorMessage}
          onRetry={this.handleRetry}
        />
      );
    }
    return this.props.children;
  }
}
