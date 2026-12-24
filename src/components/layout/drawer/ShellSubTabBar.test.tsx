import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ShellSubTabBar } from './ShellSubTabBar';

function renderBar(badges: Parameters<typeof ShellSubTabBar>[0]['badges']) {
  render(<ShellSubTabBar tab="comms" panel="chat" badges={badges} onPanelChange={vi.fn()} />);
}

describe('ShellSubTabBar badges', () => {
  it('writes a count after the label of a sub-tab that has one', () => {
    renderBar({ hackedBots: 2 });
    expect(screen.getByRole('radio', { name: 'Hacked Bots (2)' })).toBeInTheDocument();
  });

  it('shows the plain label when the count is zero or missing', () => {
    renderBar({ hackedBots: 0 });
    expect(screen.getByRole('radio', { name: 'Hacked Bots' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Log' })).toBeInTheDocument();
  });
});
