import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { createPwaUpdateStore } from '@/lib/pwaUpdateStore';
import { PwaUpdateBanner, PwaUpdatePrompt, UpdateStatusLine } from './PwaUpdateBanner';

describe('PwaUpdateBanner', () => {
  it('announces the update and wires Reload and Later', async () => {
    const onReload = vi.fn();
    const onDismiss = vi.fn();
    render(<PwaUpdateBanner onReload={onReload} onDismiss={onDismiss} />);
    expect(screen.getByRole('status')).toHaveTextContent('A new version is ready');
    await userEvent.click(screen.getByRole('button', { name: 'Reload' }));
    await userEvent.click(screen.getByRole('button', { name: 'Later' }));
    expect(onReload).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});

describe('PwaUpdateBanner while applying', () => {
  it('says it is updating and does not offer a second Reload tap', () => {
    render(<PwaUpdateBanner onReload={vi.fn()} onDismiss={vi.fn()} applying />);
    expect(screen.getByRole('button', { name: 'Updating…' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Reload' })).not.toBeInTheDocument();
  });
});

describe('PwaUpdatePrompt', () => {
  it('renders nothing until an update is waiting', () => {
    const store = createPwaUpdateStore();
    render(<PwaUpdatePrompt store={store} />);
    expect(screen.queryByTestId('pwa-update-banner')).not.toBeInTheDocument();
    act(() => store.markUpdateReady(vi.fn()));
    expect(screen.getByTestId('pwa-update-banner')).toBeInTheDocument();
  });

  it('Reload activates the update; Later hides the banner without activating', async () => {
    const store = createPwaUpdateStore();
    const apply = vi.fn();
    store.markUpdateReady(apply);
    render(<PwaUpdatePrompt store={store} />);
    await userEvent.click(screen.getByRole('button', { name: 'Reload' }));
    expect(apply).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Updating…' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Later' }));
    expect(screen.queryByTestId('pwa-update-banner')).not.toBeInTheDocument();
    expect(apply).toHaveBeenCalledTimes(1);
  });
});

describe('UpdateStatusLine', () => {
  it('is a named live region that shows its message', () => {
    render(<UpdateStatusLine label="Update check" message="You have the newest version." />);
    expect(screen.getByRole('status', { name: 'Update check' })).toHaveTextContent(
      'You have the newest version.'
    );
    expect(screen.getByRole('status')).not.toHaveClass('sr-only');
  });

  it('stays in place but hidden from sight when there is nothing to say', () => {
    render(<UpdateStatusLine label="Update check" message="" />);
    expect(screen.getByRole('status', { name: 'Update check' })).toHaveClass('sr-only');
  });
});
