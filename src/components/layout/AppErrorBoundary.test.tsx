import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { logStorage } from '@/lib/logStorage';
import { pwaUpdateStore } from '@/lib/pwaUpdateStore';
import { AppErrorBoundary, AppErrorFallback } from './AppErrorBoundary';

function ExplodingChild({ thrown }: { readonly thrown: unknown }): never {
  throw thrown;
}

describe('AppErrorFallback', () => {
  it('renders the recovery message and wires Reload app', async () => {
    const onReload = vi.fn();
    render(<AppErrorFallback message="Boom" onReload={onReload} />);
    expect(screen.getByTestId('app-error-fallback')).toBeInTheDocument();
    expect(screen.getByTestId('app-error-message')).toHaveTextContent('Boom');
    await userEvent.click(screen.getByRole('button', { name: 'Reload app' }));
    expect(onReload).toHaveBeenCalledTimes(1);
  });
});

describe('AppErrorFallback for a part of the app that failed to download', () => {
  it.each([
    'Importing a module script failed.',
    'Failed to fetch dynamically imported module: https://x.test/assets/a.js',
  ])('explains a stale install instead of a display error: %s', (message) => {
    render(<AppErrorFallback message={message} onReload={vi.fn()} />);
    expect(screen.getByTestId('app-error-fallback')).toHaveTextContent('updated while open');
    expect(screen.getByTestId('app-error-message')).toHaveTextContent(message);
  });

  it('keeps the generic wording for other errors', () => {
    render(<AppErrorFallback message="x is undefined" onReload={vi.fn()} />);
    expect(screen.getByTestId('app-error-fallback')).toHaveTextContent('unexpected display error');
  });
});

describe('AppErrorBoundary', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    pwaUpdateStore.dismiss();
  });

  it('renders children normally when no error is thrown', () => {
    render(
      <AppErrorBoundary>
        <div>Healthy shell</div>
      </AppErrorBoundary>
    );
    expect(screen.getByText('Healthy shell')).toBeInTheDocument();
  });

  it('catches render errors, shows recovery UI, and keeps PWA update banner reachable', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const recordError = vi.spyOn(logStorage, 'recordError').mockImplementation(() => undefined);
    const onReload = vi.fn();
    render(
      <AppErrorBoundary onReload={onReload}>
        <ExplodingChild thrown={new Error('Legacy probe crash')} />
      </AppErrorBoundary>
    );

    expect(screen.getByTestId('app-error-fallback')).toBeInTheDocument();
    expect(screen.getByTestId('app-error-message')).toHaveTextContent('Legacy probe crash');
    expect(recordError).toHaveBeenCalledWith('App render error: Legacy probe crash', 'error');

    act(() => pwaUpdateStore.markUpdateReady(vi.fn()));
    expect(screen.getByTestId('pwa-update-banner')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Reload app' }));
    expect(onReload).toHaveBeenCalledTimes(1);
  });

  it('formats non-Error thrown values cleanly', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(
      <AppErrorBoundary onReload={vi.fn()}>
        <ExplodingChild thrown="string failure" />
      </AppErrorBoundary>
    );
    expect(screen.getByTestId('app-error-message')).toHaveTextContent('string failure');
  });
});
