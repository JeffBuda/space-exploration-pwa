import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { RouteSummary } from '@/engine/mapTypes';
import type { ProbeLaunchView } from '@/lib/probeView';
import { SpaceportWelcomeActionDock, SpaceportWelcomeScreen } from './SpaceportWelcomeScreen';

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
  it('shows only the port heading: no hut icon, Port Secure pill or CTA buttons', () => {
    const { container } = render(<SpaceportWelcomeScreen systemName="Sol" />);
    expect(screen.getByRole('heading', { name: 'Sol Spaceport' })).toBeInTheDocument();
    expect(screen.queryByText(/Port Secure/)).not.toBeInTheDocument();
    expect(container.querySelector('svg')).toBeNull();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByText('Economy Highlights')).not.toBeInTheDocument();
  });

  it('has no Probe Bay section but the dock still offers the Launch Probe control', () => {
    const probeLaunch: ProbeLaunchView = {
      owned: { recon: 1, survey: 0 },
      activeCount: 0,
      getLaunchError: () => null,
      onLaunch: vi.fn(),
    };
    render(<SpaceportWelcomeActionDock probeLaunch={probeLaunch} />);
    expect(screen.queryByRole('region', { name: 'Probe Bay' })).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Launch Probe' })).toBeInTheDocument();
  });
});

describe('SpaceportWelcomeActionDock', () => {
  it('Enter Spaceport Market is the single primary CTA', () => {
    render(
      <SpaceportWelcomeActionDock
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

  it('wires every CTA', async () => {
    const handlers = {
      onEnterMarket: vi.fn(),
      onOpenJobBoard: vi.fn(),
      onOpenStarMap: vi.fn(),
      onUndock: vi.fn(),
      onContinueRoute: vi.fn(),
    };
    render(<SpaceportWelcomeActionDock routeSummary={ROUTE} {...handlers} />);
    await userEvent.click(screen.getByRole('button', { name: /Enter Spaceport Market/ }));
    await userEvent.click(screen.getByRole('button', { name: /Job Board/ }));
    await userEvent.click(screen.getByRole('button', { name: /Open Star Map/ }));
    await userEvent.click(screen.getByRole('button', { name: /Undock to System Orbit/ }));
    await userEvent.click(screen.getByRole('button', { name: /Continue Route → Kepler/ }));
    Object.values(handlers).forEach((handler) => expect(handler).toHaveBeenCalledTimes(1));
  });

  it('omits Continue Route without a plotted route and flags insufficient energy', () => {
    const { rerender } = render(<SpaceportWelcomeActionDock />);
    expect(screen.queryByRole('button', { name: /Continue Route/ })).not.toBeInTheDocument();
    rerender(
      <SpaceportWelcomeActionDock
        routeSummary={{ ...ROUTE, canAfford: false, energyShortfall: 2.4000000000000004 }}
      />
    );
    const cta = screen.getByRole('button', { name: /Insufficient Energy \(Need 3 EN\)/ });
    expect(cta).toBeDisabled();
    expect(cta.textContent).not.toMatch(/\d+\.\d{2,}/);
  });
});
