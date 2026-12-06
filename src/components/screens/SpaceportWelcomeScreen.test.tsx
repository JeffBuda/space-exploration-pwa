import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { RouteSummary } from '@/engine/mapTypes';
import { SpaceportWelcomeScreen } from './SpaceportWelcomeScreen';

const ROUTE: RouteSummary = {
  legs: [
    {
      legIndex: 0,
      fromNodeId: 'sol',
      toNodeId: 'kepler',
      toNodeName: 'Kepler',
      distanceLY: 4,
      energyCost: 4,
      durationSeconds: 240,
    },
  ],
  totalDistanceLY: 4,
  totalEnergyCost: 4,
  totalDurationSeconds: 240,
  canAfford: true,
  energyShortfall: 0,
};

const isPrimary = (el: HTMLElement) => el.className.split(' ').includes('bg-primary');

describe('SpaceportWelcomeScreen', () => {
  it('no longer shows the Economy Highlights or Summary panels', () => {
    render(<SpaceportWelcomeScreen systemName="Sol" />);
    expect(screen.getByRole('heading', { name: 'Sol Spaceport' })).toBeInTheDocument();
    expect(screen.queryByText('Economy Highlights')).not.toBeInTheDocument();
    expect(screen.queryByText('Summary')).not.toBeInTheDocument();
    expect(screen.queryByText('Cargo Units')).not.toBeInTheDocument();
  });

  it('Enter Spaceport Market is the single primary CTA', () => {
    render(
      <SpaceportWelcomeScreen
        systemName="Sol"
        routeSummary={ROUTE}
        onEnterMarket={vi.fn()}
        onOpenJobBoard={vi.fn()}
        onOpenStarMap={vi.fn()}
        onUndock={vi.fn()}
        onContinueRoute={vi.fn()}
      />
    );
    const primaries = screen.getAllByRole('button').filter(isPrimary);
    expect(primaries).toHaveLength(1);
    expect(primaries[0]).toHaveTextContent('Enter Spaceport Market');
  });

  it('wires Enter Market, Open Star Map and Continue Route', async () => {
    const onEnterMarket = vi.fn();
    const onOpenStarMap = vi.fn();
    const onContinueRoute = vi.fn();
    render(
      <SpaceportWelcomeScreen
        systemName="Sol"
        routeSummary={ROUTE}
        onEnterMarket={onEnterMarket}
        onOpenStarMap={onOpenStarMap}
        onContinueRoute={onContinueRoute}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: /Enter Spaceport Market/ }));
    await userEvent.click(screen.getByRole('button', { name: /Open Star Map/ }));
    await userEvent.click(screen.getByRole('button', { name: /Continue Route → Kepler/ }));
    expect(onEnterMarket).toHaveBeenCalledTimes(1);
    expect(onOpenStarMap).toHaveBeenCalledTimes(1);
    expect(onContinueRoute).toHaveBeenCalledTimes(1);
  });
});
