import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PirateLossActionDock, PirateLossScreen } from './PirateLossScreen';

describe('PirateLossScreen', () => {
  it('empty hold: shows the breach copy and -5 EN damage, with no "Energy now" row', () => {
    render(<PirateLossScreen hasEmptyHold />);
    expect(screen.getByText('Pirate Loss')).toBeInTheDocument();
    expect(
      screen.getByText('Hold Breached — Cargo Hold Was Empty (0 Units Stolen)')
    ).toBeInTheDocument();
    expect(screen.getByText('-5 EN Thruster Damage')).toBeInTheDocument();
    expect(screen.queryByText(/Energy now/)).not.toBeInTheDocument();
    expect(screen.queryByText('Stolen Cargo')).not.toBeInTheDocument();
  });

  it('non-empty hold: lists stolen cargo and hides the zero-damage row', () => {
    render(<PirateLossScreen stolenCargo={[{ symbol: 'Fe', name: 'Iron', quantity: 3 }]} />);
    expect(screen.getByText('Stolen Cargo')).toBeInTheDocument();
    expect(screen.queryByText(/Thruster Damage/)).not.toBeInTheDocument();
    expect(screen.queryByText(/-0 EN/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Energy now/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Hold Breached/)).not.toBeInTheDocument();
  });

  it('after a lost d100 skip, shows the roll and what it needed', () => {
    render(<PirateLossScreen skipRoll={{ roll: 31, threshold: 50, succeeded: false }} />);
    expect(screen.getByText(/d100 roll:/)).toHaveTextContent('d100 roll: 31 (needed 50+)');
  });

  it('shows no roll when the jammer simply ran out of time', () => {
    render(<PirateLossScreen />);
    expect(screen.queryByText(/d100 roll/)).not.toBeInTheDocument();
  });
});

describe('PirateLossScreen teaching', () => {
  const nextStep = { title: 'Arriving at Kolmogorov', detail: '2m left' };

  it('says the lane is now marked and names the one next step', () => {
    render(
      <PirateLossScreen
        teaching={{ laneLine: 'Sol → Kolmogorov is now marked ☠ on your chart', nextStep }}
      />
    );
    expect(screen.getByText('Sol → Kolmogorov is now marked ☠ on your chart')).toBeInTheDocument();
    expect(screen.getByText(/Arriving at Kolmogorov · 2m left/)).toHaveTextContent(
      'Next: Arriving at Kolmogorov · 2m left'
    );
  });

  it('shows no lane line when no lane is in flight', () => {
    render(<PirateLossScreen teaching={{ laneLine: null, nextStep }} />);
    expect(screen.queryByText(/marked ☠/)).not.toBeInTheDocument();
    expect(screen.getByText(/Next:/)).toBeInTheDocument();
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
