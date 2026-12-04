import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PirateLossActionDock, PirateLossScreen } from './PirateLossScreen';

describe('PirateLossScreen', () => {
  it('empty hold: shows the breach copy, -5 EN damage and the post-penalty energy', () => {
    render(<PirateLossScreen hasEmptyHold energy={50} maxEnergy={100} />);
    expect(screen.getByText('Pirate Loss')).toBeInTheDocument();
    expect(
      screen.getByText('Hold Breached — Cargo Hold Was Empty (0 Units Stolen)')
    ).toBeInTheDocument();
    expect(screen.getByText('-5 EN Thruster Damage')).toBeInTheDocument();
    expect(screen.getByText('Energy now: 45 / 100')).toBeInTheDocument();
    expect(screen.queryByText('Stolen Cargo')).not.toBeInTheDocument();
  });

  it('empty hold: clamps the displayed energy at 0 (never negative)', () => {
    render(<PirateLossScreen hasEmptyHold energy={3} maxEnergy={100} />);
    expect(screen.getByText('Energy now: 0 / 100')).toBeInTheDocument();
  });

  it('non-empty hold: lists stolen cargo and applies no energy penalty', () => {
    render(
      <PirateLossScreen
        energy={50}
        maxEnergy={100}
        stolenCargo={[{ symbol: 'Fe', name: 'Iron', quantity: 3 }]}
      />
    );
    expect(screen.getByText('Stolen Cargo')).toBeInTheDocument();
    expect(screen.getByText('-0 EN Thruster Damage')).toBeInTheDocument();
    expect(screen.getByText('Energy now: 50 / 100')).toBeInTheDocument();
    expect(screen.queryByText(/Hold Breached/)).not.toBeInTheDocument();
  });
});

describe('PirateLossActionDock', () => {
  it('fires onContinueTransit when Continue Transit is tapped', async () => {
    const onContinueTransit = vi.fn();
    render(<PirateLossActionDock onContinueTransit={onContinueTransit} />);
    await userEvent.click(screen.getByRole('button', { name: 'Continue Transit' }));
    expect(onContinueTransit).toHaveBeenCalledTimes(1);
  });
});
