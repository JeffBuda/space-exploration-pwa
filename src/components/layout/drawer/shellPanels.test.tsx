import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { deliveryItem } from '@/test/deliveryItem';
import { renderShellPanel } from './shellPanels';

const ctx = () => ({ onPanelChange: vi.fn(), onCollapse: vi.fn() });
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

  it('Comms lists Logs first as the primary channel, with StarBot second', () => {
    render(renderShellPanel('log', { logEntries: [] }, ctx()));
    const [logs, starbot] = screen
      .getByRole('group', { name: 'Comms channel' })
      .querySelectorAll('button');
    expect(logs).toHaveAccessibleName('Logs');
    expect(starbot).toHaveAccessibleName('StarBot');
  });

  it('Comms opens on Logs: Logs is primary and pressed, StarBot is secondary', () => {
    render(renderShellPanel('log', { logEntries: [] }, ctx()));
    const logs = screen.getByRole('button', { name: 'Logs' });
    const starbot = screen.getByRole('button', { name: 'StarBot' });
    expect(logs).toHaveAttribute('aria-pressed', 'true');
    expect(logs).toHaveClass('bg-primary');
    expect(starbot).toHaveAttribute('aria-pressed', 'false');
    expect(starbot).toHaveClass('bg-secondary');
    expect(screen.getByText('Log Empty')).toBeInTheDocument();
  });

  it('Comms reports each channel choice and makes the open channel primary', async () => {
    const context = ctx();
    const { rerender } = render(renderShellPanel('log', { logEntries: [] }, context));
    await userEvent.click(screen.getByRole('button', { name: 'StarBot' }));
    expect(context.onPanelChange).toHaveBeenLastCalledWith('chat');
    rerender(renderShellPanel('chat', {}, context));
    expect(screen.getByRole('log', { name: 'StarBot conversation' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'StarBot' })).toHaveClass('bg-primary');
    expect(screen.getByRole('button', { name: 'Logs' })).toHaveClass('bg-secondary');
    await userEvent.click(screen.getByRole('button', { name: 'Logs' }));
    expect(context.onPanelChange).toHaveBeenLastCalledWith('log');
  });

  it('Comms gives the StarBot channel a robot glyph that screen readers skip', () => {
    render(renderShellPanel('log', {}, ctx()));
    expect(screen.getByText('🤖')).toHaveAttribute('aria-hidden', 'true');
  });

  it('other panels render unchanged', () => {
    render(renderShellPanel('game', {}, ctx()));
    expect(screen.getByText('Game Utilities')).toBeInTheDocument();
  });
});
