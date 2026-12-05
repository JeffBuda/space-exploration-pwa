import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SOL_BODIES } from '@/lib/game';
import type { RouteSummary } from '@/engine/mapTypes';
import { deepFreeze } from '@/test/deepFreeze';
import { StarSystemActionDock, StarSystemScreen } from './StarSystemScreen';

const bodies = deepFreeze(SOL_BODIES.map((b) => ({ ...b })));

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
    energyShortfall: canAfford ? 0 : 12,
  });
}

describe('StarSystemScreen', () => {
  it('opens in Orbit View by default and offers an Orbit | List toggle', () => {
    render(<StarSystemScreen systemName="Sol" bodies={bodies} />);
    expect(screen.getByTestId('orbit-view')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Orbit' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'List' })).not.toBeChecked();
  });

  it('switches between Orbit View and the full List View', async () => {
    render(<StarSystemScreen systemName="Sol" bodies={bodies} />);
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
    await userEvent.click(screen.getByTestId(`orbit-body-${bodies[2].id}`));
    expect(onSelectBody).toHaveBeenLastCalledWith(bodies[2]);
    await userEvent.click(screen.getByRole('radio', { name: 'List' }));
    await userEvent.click(screen.getByText(bodies[2].name));
    expect(onSelectBody).toHaveBeenLastCalledWith(bodies[2]);
  });

  it('shows the system name, safety badge and one card per body in List View', async () => {
    render(<StarSystemScreen systemName="Sol" systemSafety="Safe" bodies={bodies} />);
    await userEvent.click(screen.getByRole('radio', { name: 'List' }));
    expect(screen.getByRole('heading', { name: 'Sol' })).toBeInTheDocument();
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

  it('flags unsafe systems', () => {
    render(<StarSystemScreen systemName="Rift" systemSafety="Unsafe" bodies={[]} />);
    expect(screen.getByText('Unsafe')).toBeInTheDocument();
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

  it('with a plotted route: Continue Route first (primary), Open Star Chart second (secondary)', () => {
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
      'Continue Route → Proxima (30 EN)',
      'Open Star Chart',
      'Back to Spaceport',
    ]);
    expect(screen.getByRole('button', { name: 'Open Star Chart' }).className).toContain(
      'bg-secondary'
    );
  });

  it('renders no buttons without a spaceport, a route or a star chart handler', () => {
    render(<StarSystemActionDock hasSpaceport={false} />);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });
});
