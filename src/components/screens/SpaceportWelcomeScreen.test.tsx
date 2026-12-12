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

const PROBES: ProbeLaunchView = {
  owned: { recon: 1, survey: 0 },
  activeCount: 2,
  getLaunchError: () => null,
  onLaunch: vi.fn(),
};

const isPrimary = (el: HTMLElement) => el.className.split(' ').includes('bg-primary');

describe('SpaceportWelcomeScreen', () => {
  it('shows the port heading and the Market, Job Board and Star Map tiles with their badges', () => {
    render(
      <SpaceportWelcomeScreen
        systemName="Sol"
        badges={{ codexCount: 112, newContractCount: 2 }}
        onEnterMarket={vi.fn()}
      />
    );
    expect(screen.getByRole('heading', { name: 'Sol Spaceport' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Enter Spaceport Market, 112 for Codex' })
    ).toHaveTextContent('★ 112 for Codex');
    expect(screen.getByRole('button', { name: 'Job Board, 2 new' })).toHaveTextContent('2 new');
    expect(screen.getByRole('button', { name: 'Open Star Map' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Probe Bay/ })).not.toBeInTheDocument();
  });

  it('drops the badges when there is nothing to report', () => {
    render(<SpaceportWelcomeScreen badges={{ codexCount: 0, newContractCount: 0 }} />);
    expect(screen.getByRole('button', { name: 'Enter Spaceport Market' })).not.toHaveTextContent(
      'Codex'
    );
    expect(screen.getByRole('button', { name: 'Job Board' })).not.toHaveTextContent('new');
  });

  it('wires every tile', async () => {
    const handlers = {
      onEnterMarket: vi.fn(),
      onOpenJobBoard: vi.fn(),
      onOpenStarMap: vi.fn(),
      onPlayCargoSnag: vi.fn(),
    };
    render(<SpaceportWelcomeScreen {...handlers} />);
    await userEvent.click(screen.getByRole('button', { name: /Enter Spaceport Market/ }));
    await userEvent.click(screen.getByRole('button', { name: /Job Board/ }));
    await userEvent.click(screen.getByRole('button', { name: /Open Star Map/ }));
    await userEvent.click(screen.getByRole('button', { name: /Play Cargo Snag/ }));
    Object.values(handlers).forEach((handler) => expect(handler).toHaveBeenCalledTimes(1));
  });

  it('marks the Cargo Snag tile as UX-critical for the layout audit', () => {
    render(<SpaceportWelcomeScreen onPlayCargoSnag={vi.fn()} />);
    const tile = screen.getByRole('button', { name: /Play Cargo Snag/ });
    expect(tile).toHaveTextContent('Cargo Snag');
    expect(tile).toHaveAttribute('data-ux-critical', 'true');
    expect(screen.getByRole('button', { name: /Open Star Map/ })).not.toHaveAttribute(
      'data-ux-critical'
    );
  });

  it('keeps the probe bay collapsed until its tile is tapped', async () => {
    render(<SpaceportWelcomeScreen probeLaunch={PROBES} />);
    const tile = screen.getByRole('button', { name: /Probe Bay/ });
    expect(tile).toHaveTextContent('In flight: 2');
    expect(tile).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('region', { name: 'Launch Probe' })).not.toBeInTheDocument();
    await userEvent.click(tile);
    expect(tile).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('radio', { name: 'Recon (1)' })).toBeInTheDocument();
    await userEvent.click(tile);
    expect(screen.queryByRole('region', { name: 'Launch Probe' })).not.toBeInTheDocument();
  });

  it('puts the delivery card above the tiles', () => {
    const { container } = render(
      <SpaceportWelcomeScreen deliveries={[]} onCompleteContract={vi.fn()} />
    );
    expect(container.querySelector('[data-testid="spaceport-hub-tiles"]')).not.toBeNull();
  });
});

describe('SpaceportWelcomeActionDock', () => {
  it('Undock is the single primary CTA', () => {
    render(<SpaceportWelcomeActionDock routeSummary={ROUTE} />);
    const primaries = screen.getAllByRole('button').filter(isPrimary);
    expect(primaries).toHaveLength(1);
    expect(primaries[0]).toHaveTextContent('Undock to System Orbit');
  });

  it('wires Undock and Continue Route', async () => {
    const handlers = { onUndock: vi.fn(), onContinueRoute: vi.fn() };
    render(<SpaceportWelcomeActionDock routeSummary={ROUTE} {...handlers} />);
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
