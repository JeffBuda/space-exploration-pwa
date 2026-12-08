import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { DeliveryItem } from '@/lib/contractView';
import { renderShellPanel } from './shellPanels';

const ctx = () => ({ onPanelChange: vi.fn(), onCollapse: vi.fn() });
const ITEM = { contract: { id: 'c1' }, atDestination: false } as unknown as DeliveryItem;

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

  it('Comms shows the Log when it is the current panel', () => {
    render(renderShellPanel('log', { logEntries: [] }, ctx()));
    expect(screen.getByRole('radio', { name: 'Log' })).toBeChecked();
    expect(screen.getByText('Log Empty')).toBeInTheDocument();
  });

  it('other panels render as before', () => {
    render(renderShellPanel('game', {}, ctx()));
    expect(screen.getByText('Game Utilities')).toBeInTheDocument();
  });
});
