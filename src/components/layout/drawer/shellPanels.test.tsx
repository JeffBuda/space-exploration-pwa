import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { deliveryItem } from '@/test/deliveryItem';
import { FINANCIALS } from '@/test/financialsView';
import { renderShellPanel } from './shellPanels';

const ctx = (keyboardOpen = false, showDeveloper = false) => ({
  onPanelChange: vi.fn(),
  onCollapse: vi.fn(),
  keyboardOpen,
  showDeveloper,
});
const ITEM = deliveryItem();

describe('renderShellPanel', () => {
  it('Hold shows the cargo and never the contracts', () => {
    render(renderShellPanel('cargo', { cargoHold: [], contracts: [ITEM] }, ctx()));
    expect(screen.getByText('Hold Empty')).toBeInTheDocument();
    expect(screen.queryByText(/Active Contracts/)).not.toBeInTheDocument();
  });

  it('Missions shows the contracts above the Goals and Codex, or just Goals with none', () => {
    const { unmount } = render(renderShellPanel('achievements', { contracts: [ITEM] }, ctx()));
    expect(screen.getByText('Active Contracts (1 / 4)')).toBeInTheDocument();
    expect(screen.getByText('Discovery Codex')).toBeInTheDocument();
    unmount();
    render(renderShellPanel('achievements', {}, ctx()));
    expect(screen.queryByText(/Active Contracts/)).not.toBeInTheDocument();
  });

  it('Comms toggles between StarBot and the Log and reports the choice', async () => {
    const context = ctx();
    render(renderShellPanel('chat', {}, context));
    expect(screen.getByRole('radio', { name: 'StarBot' })).toBeChecked();
    expect(screen.getByRole('log', { name: 'StarBot conversation' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'Log' }));
    expect(context.onPanelChange).toHaveBeenCalledWith('log');
  });

  it('Comms offers Financials beside StarBot and the Log and shows the balance sheet', async () => {
    const context = ctx();
    render(renderShellPanel('financials', { financials: FINANCIALS }, context));
    expect(screen.getByRole('radio', { name: 'Financials' })).toBeChecked();
    expect(screen.getByTestId('financials-tab')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'StarBot' }));
    expect(context.onPanelChange).toHaveBeenCalledWith('chat');
  });

  it('Comms hides the channel toggle while the keyboard is up', () => {
    render(renderShellPanel('chat', {}, ctx(true)));
    expect(screen.queryByRole('radio', { name: 'StarBot' })).not.toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'Log' })).not.toBeInTheDocument();
    expect(screen.getByRole('log', { name: 'StarBot conversation' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Message to StarBot' })).toBeInTheDocument();
  });

  it('Comms shows the Log when it is the current panel', () => {
    render(renderShellPanel('log', { logEntries: [] }, ctx()));
    expect(screen.getByRole('radio', { name: 'Log' })).toBeChecked();
    expect(screen.getByText('Log Empty')).toBeInTheDocument();
  });

  it('other panels render unchanged', async () => {
    render(renderShellPanel('game', {}, ctx()));
    // Game panel is lazy-loaded; wait for its chunk.
    expect(await screen.findByRole('heading', { name: 'Save data' })).toBeInTheDocument();
  });

  it('Game toggles between Game and Developer when the build offers Developer', async () => {
    const context = ctx(false, true);
    render(renderShellPanel('game', {}, context));
    expect(screen.getByRole('radio', { name: 'Game' })).toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: 'Developer' }));
    expect(context.onPanelChange).toHaveBeenCalledWith('debug');
  });

  it('the Developer panel renders without a toggle when the build does not offer it', () => {
    render(
      renderShellPanel(
        'debug',
        {
          debug: {
            getLogSnapshotSync: () => ({ entries: [], errors: [], initialSnapshot: null }),
            copyLogs: vi.fn(),
            copyError: vi.fn(),
          },
        },
        ctx()
      )
    );
    expect(screen.queryByRole('radio', { name: 'Developer' })).not.toBeInTheDocument();
  });
});
