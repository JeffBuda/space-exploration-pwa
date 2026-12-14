import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SOL_BODIES } from '@/lib/game';
import type { RouteSummary } from '@/engine/mapTypes';
import { deepFreeze } from '@/test/deepFreeze';
import { StarSystemScreen } from './StarSystemScreen';
import { StarSystemActionDock } from './StarSystemActionDock';

const bodies = deepFreeze(SOL_BODIES.map((b) => ({ ...b, scanned: false })));
const scannedBodies = deepFreeze(SOL_BODIES.map((b) => ({ ...b, scanned: true })));

function summary(canAfford: boolean): RouteSummary {
  return deepFreeze({
    legs: [
      {
        legIndex: 0,
        fromNodeId: 'sol',
        toNodeId: 'proxima',
        toNodeName: 'Proxima',
        distanceLY: 4,
        energyCost: 30,
        durationSeconds: 60,
      },
    ],
    totalDistanceLY: 4,
    totalEnergyCost: 30,
    totalDurationSeconds: 60,
    canAfford,
    energyShortfall: canAfford ? 0 : 11.2400000000001,
  });
}

describe('StarSystemScreen', () => {
  it('opens in Orbit View by default and offers an Orbit | List toggle', async () => {
    render(<StarSystemScreen systemName="Sol" bodies={bodies} />);
    expect(screen.getByTestId('orbit-view-loading')).toBeInTheDocument();
    expect(await screen.findByTestId('orbit-view')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Orbit' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'List' })).not.toBeChecked();
  });

  it('switches between Orbit View and the full List View', async () => {
    render(<StarSystemScreen systemName="Sol" bodies={scannedBodies} />);
    expect(await screen.findByTestId('orbit-view')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'List' }));
    expect(screen.queryByTestId('orbit-view')).not.toBeInTheDocument();
    expect(screen.getAllByText('Safe').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Unsafe').length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole('radio', { name: 'Orbit' }));
    expect(screen.getByTestId('orbit-view')).toBeInTheDocument();
    // Re-clicking the active option must not leave the screen without a view.
    await userEvent.click(screen.getByRole('radio', { name: 'Orbit' }));
    expect(screen.getByTestId('orbit-view')).toBeInTheDocument();
  });

  it('tapping a body in Orbit View reports the same body as the list row', async () => {
    const onSelectBody = vi.fn();
    render(<StarSystemScreen systemName="Sol" bodies={bodies} onSelectBody={onSelectBody} />);
    await userEvent.click(await screen.findByTestId(`orbit-body-${bodies[2].id}`));
    expect(onSelectBody).toHaveBeenLastCalledWith(bodies[2]);
    await userEvent.click(screen.getByRole('radio', { name: 'List' }));
    await userEvent.click(screen.getByText(bodies[2].name));
    expect(onSelectBody).toHaveBeenLastCalledWith(bodies[2]);
  });

  it('shows the system name and one card per body in List View, with no header safety badge', async () => {
    render(<StarSystemScreen systemName="Sol" bodies={bodies} />);
    await userEvent.click(screen.getByRole('radio', { name: 'List' }));
    expect(screen.getByRole('heading', { name: 'Sol' })).toBeInTheDocument();
    expect(screen.queryByText('Safe')).not.toBeInTheDocument();
    expect(screen.queryByText('Unsafe')).not.toBeInTheDocument();
    for (const body of bodies) {
      expect(screen.getByText(body.name)).toBeInTheDocument();
    }
  });

  it('selecting a body card reports that body', async () => {
    const onSelectBody = vi.fn();
    render(<StarSystemScreen systemName="Sol" bodies={bodies} onSelectBody={onSelectBody} />);
    await userEvent.click(screen.getByRole('radio', { name: 'List' }));
    await userEvent.click(screen.getByText(bodies[0].name));
    expect(onSelectBody).toHaveBeenCalledWith(bodies[0]);
  });

  it('hides body Safe/Unsafe tags until each body is scanned', async () => {
    render(<StarSystemScreen systemName="Sol" bodies={bodies} />);
    await userEvent.click(screen.getByRole('radio', { name: 'List' }));
    expect(screen.queryByText('Safe')).not.toBeInTheDocument();
    expect(screen.queryByText('Unsafe')).not.toBeInTheDocument();
  });

  it('marks the selected body card as pressed', async () => {
    render(<StarSystemScreen systemName="Sol" bodies={bodies} selectedBodyId={bodies[1].id} />);
    await userEvent.click(screen.getByRole('radio', { name: 'List' }));
    const pressed = screen.getAllByRole('button', { pressed: true });
    expect(pressed).toHaveLength(1);
    expect(pressed[0]).toHaveTextContent(bodies[1].name);
  });
});

describe('StarSystemActionDock', () => {
  it('shows Spaceport only when the system has one and wires its callback', async () => {
    const onOpenSpaceport = vi.fn();
    const { rerender } = render(
      <StarSystemActionDock hasSpaceport onOpenSpaceport={onOpenSpaceport} />
    );
    await userEvent.click(screen.getByRole('button', { name: /Spaceport/ }));
    expect(onOpenSpaceport).toHaveBeenCalledTimes(1);
    rerender(<StarSystemActionDock hasSpaceport={false} onOpenSpaceport={onOpenSpaceport} />);
    expect(screen.queryByRole('button', { name: /Spaceport/ })).not.toBeInTheDocument();
  });

  it('Continue Route is enabled when affordable and names the first leg', async () => {
    const onContinueRoute = vi.fn();
    render(
      <StarSystemActionDock
        hasSpaceport={false}
        routeSummary={summary(true)}
        onContinueRoute={onContinueRoute}
      />
    );
    const cta = screen.getByRole('button', { name: 'Continue Route → Proxima (30 EN)' });
    expect(cta).toBeEnabled();
    await userEvent.click(cta);
    expect(onContinueRoute).toHaveBeenCalledTimes(1);
  });

  it('Continue Route is disabled and explains the shortfall when unaffordable', async () => {
    const onContinueRoute = vi.fn();
    render(
      <StarSystemActionDock
        hasSpaceport={false}
        routeSummary={summary(false)}
        onContinueRoute={onContinueRoute}
      />
    );
    const cta = screen.getByRole('button', { name: 'Insufficient Energy (Need 12 EN)' });
    expect(cta).toBeDisabled();
    expect(cta.textContent).not.toMatch(/\d+\.\d{2,}/);
    await userEvent.click(cta);
    expect(onContinueRoute).not.toHaveBeenCalled();
  });

  it('Open Star Chart is the primary CTA when no route is plotted, and fires its callback', async () => {
    const onOpenStarChart = vi.fn();
    render(<StarSystemActionDock hasSpaceport={false} onOpenStarChart={onOpenStarChart} />);
    const cta = screen.getByRole('button', { name: 'Open Star Chart' });
    expect(cta.className).toContain('bg-primary');
    await userEvent.click(cta);
    expect(onOpenStarChart).toHaveBeenCalledTimes(1);
  });

  it('with a plotted route: Open Star Chart and Back lead, Continue Route is last (primary)', () => {
    render(
      <StarSystemActionDock
        hasSpaceport
        routeSummary={summary(true)}
        onContinueRoute={vi.fn()}
        onOpenStarChart={vi.fn()}
        onOpenSpaceport={vi.fn()}
      />
    );
    const labels = screen.getAllByRole('button').map((b) => b.textContent?.trim());
    expect(labels).toEqual([
      'Open Star Chart',
      'Back to Spaceport',
      'Continue Route → Proxima (30 EN)',
    ]);
    expect(screen.getByRole('button', { name: 'Open Star Chart' }).className).toContain(
      'bg-secondary'
    );
  });

  it('Scan <body> is the only primary CTA and shows the body info card', async () => {
    const onGoToBody = vi.fn();
    render(
      <StarSystemActionDock
        hasSpaceport
        routeSummary={summary(true)}
        selectedBody={scannedBodies[0]}
        onGoToBody={onGoToBody}
        onContinueRoute={vi.fn()}
        onOpenStarChart={vi.fn()}
        onOpenSpaceport={vi.fn()}
      />
    );
    expect(screen.getByTestId('body-info-card')).toHaveTextContent(scannedBodies[0].name);
    const labels = screen.getAllByRole('button').map((b) => b.textContent?.trim());
    expect(labels.at(-1)).toBe(`Go to ${scannedBodies[0].name}`);
    expect(labels).not.toContain(`Scan ${scannedBodies[0].name}`);
    const primaries = screen
      .getAllByRole('button')
      .filter((b) => b.className.includes('bg-primary'));
    expect(primaries).toHaveLength(1);
    await userEvent.click(primaries[0]);
    expect(onGoToBody).toHaveBeenCalledWith(scannedBodies[0]);
  });

  it('an unscanned body offers Scan <body>; a scanned one offers Go to <body>', async () => {
    const onGoToBody = vi.fn();
    const unscanned = { ...scannedBodies[0], scanned: false };
    render(
      <StarSystemActionDock hasSpaceport={false} selectedBody={unscanned} onGoToBody={onGoToBody} />
    );
    expect(
      screen.queryByRole('button', { name: `Go to ${unscanned.name}` })
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: `Scan ${unscanned.name}` }));
    expect(onGoToBody).toHaveBeenCalledWith(unscanned);
  });

  it('Scan System is the primary CTA at an unscanned system and fires its callback', async () => {
    const onScanSystem = vi.fn();
    render(
      <StarSystemActionDock
        hasSpaceport={false}
        needsScan
        onScanSystem={onScanSystem}
        currentEnergy={100}
        onOpenStarChart={vi.fn()}
      />
    );
    const cta = screen.getByRole('button', { name: 'Scan System (5 EN)' });
    expect(cta.className).toContain('bg-primary');
    expect(screen.getByRole('button', { name: 'Open Star Chart' }).className).toContain(
      'bg-secondary'
    );
    await userEvent.click(cta);
    expect(onScanSystem).toHaveBeenCalledTimes(1);
  });

  it('hides Scan System once the system is scanned, and disables it when energy is short', () => {
    render(
      <StarSystemActionDock hasSpaceport={false} onScanSystem={vi.fn()} onOpenStarChart={vi.fn()} />
    );
    expect(screen.queryByRole('button', { name: /Scan System/ })).not.toBeInTheDocument();
    render(
      <StarSystemActionDock
        hasSpaceport={false}
        needsScan
        onScanSystem={vi.fn()}
        currentEnergy={4}
        onOpenStarChart={vi.fn()}
      />
    );
    expect(screen.getByRole('button', { name: 'Scan System (5 EN)' })).toBeDisabled();
  });

  it('a selected body keeps Scan <body> primary, with Scan System demoted to secondary', () => {
    render(
      <StarSystemActionDock
        hasSpaceport={false}
        needsScan
        onScanSystem={vi.fn()}
        currentEnergy={100}
        selectedBody={scannedBodies[0]}
        onGoToBody={vi.fn()}
        onOpenStarChart={vi.fn()}
      />
    );
    const primaries = screen
      .getAllByRole('button')
      .filter((b) => b.className.includes('bg-primary'));
    expect(primaries).toHaveLength(1);
    expect(primaries[0].textContent).toContain(`Go to ${scannedBodies[0].name}`);
    expect(screen.getByRole('button', { name: 'Scan System (5 EN)' }).className).toContain(
      'bg-secondary'
    );
  });

  it('renders no buttons without a spaceport, a route or a star chart handler', () => {
    render(<StarSystemActionDock hasSpaceport={false} />);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });
});
