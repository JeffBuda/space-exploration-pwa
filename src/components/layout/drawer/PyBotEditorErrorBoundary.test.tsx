import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { logStorage } from '@/lib/logStorage';
import { PyBotEditorErrorBoundary, PyBotEditorErrorFallback } from './PyBotEditorErrorBoundary';

function ExplodingEditor({
  shouldThrow,
  thrown = new Error('CodeMirror mount failed'),
}: {
  readonly shouldThrow: boolean;
  readonly thrown?: unknown;
}) {
  if (shouldThrow) throw thrown;
  return <div data-testid="healthy-editor">Editor ready</div>;
}

describe('PyBotEditorErrorFallback', () => {
  it('renders the editor recovery UI and wires Retry editor', async () => {
    const onRetry = vi.fn();
    render(<PyBotEditorErrorFallback message="Parse failure" onRetry={onRetry} />);
    expect(screen.getByTestId('pybot-editor-error-fallback')).toBeInTheDocument();
    expect(screen.getByTestId('pybot-editor-error-message')).toHaveTextContent('Parse failure');
    await userEvent.click(screen.getByRole('button', { name: 'Retry editor' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

describe('PyBotEditorErrorBoundary', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders children normally when no error is thrown', () => {
    render(
      <PyBotEditorErrorBoundary>
        <ExplodingEditor shouldThrow={false} />
      </PyBotEditorErrorBoundary>
    );
    expect(screen.getByTestId('healthy-editor')).toBeInTheDocument();
  });

  it('catches editor errors and recovers when Retry editor is clicked', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const recordError = vi.spyOn(logStorage, 'recordError').mockImplementation(() => undefined);
    let broken = true;
    function ToggleableEditor() {
      if (broken) throw new Error('Editor crash');
      return <div data-testid="recovered-editor">Recovered</div>;
    }

    render(
      <PyBotEditorErrorBoundary label="Script Editor">
        <ToggleableEditor />
      </PyBotEditorErrorBoundary>
    );

    expect(screen.getByTestId('pybot-editor-error-fallback')).toBeInTheDocument();
    expect(screen.getByTestId('pybot-editor-error-message')).toHaveTextContent('Editor crash');
    expect(recordError).toHaveBeenCalledWith('PyBot editor render error: Editor crash', 'error');

    broken = false;
    await userEvent.click(screen.getByRole('button', { name: 'Retry editor' }));
    expect(screen.getByTestId('recovered-editor')).toBeInTheDocument();
  });

  it('resets automatically when resetKey changes and handles non-Error throws', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { rerender } = render(
      <PyBotEditorErrorBoundary resetKey="script-a">
        <ExplodingEditor shouldThrow thrown="unexpected string error" />
      </PyBotEditorErrorBoundary>
    );
    expect(screen.getByTestId('pybot-editor-error-message')).toHaveTextContent(
      'unexpected string error'
    );

    rerender(
      <PyBotEditorErrorBoundary resetKey="script-b">
        <ExplodingEditor shouldThrow={false} />
      </PyBotEditorErrorBoundary>
    );
    expect(screen.getByTestId('healthy-editor')).toBeInTheDocument();
  });
});
