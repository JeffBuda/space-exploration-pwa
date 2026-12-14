import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { RouteEdge, RouteSummary, StarNode } from '@/engine/mapTypes';
import { deepFreeze } from '@/test/deepFreeze';
import { NavTab } from './NavTab';

const node = (id: string, x: number, overrides: Partial<StarNode> = {}): StarNode => ({
  id,
  name: id.toUpperCase(),
  x,
  y: 0,
  isDiscovered: true,
  hasSpaceport: id === 'sol',
  isFrontier: false,
  safety: 'Safe',
  bodyCount: 2,
  resourceHints: ['He'],
  ...overrides,
});

const NODES = deepFreeze<Record<string, StarNode>>({
  sol: node('sol', 0),
  aaa: node('aaa', 3),
  bbb: node('bbb', 6, { isFrontier: true }),
});
const EDGES = deepFreeze<RouteEdge[]>([
  { id: 'sol-aaa', sourceId: 'sol', targetId: 'aaa', distanceLY: 3, hasPirates: false },
  { id: 'aaa-bbb', sourceId: 'aaa', targetId: 'bbb', distanceLY: 3, hasPirates: false },
]);
const SUMMARY = deepFreeze<RouteSummary>({
  legs: [
    {
      legIndex: 0,
      fromNodeId: 'sol',
      toNodeId: 'aaa',
      toNodeName: 'AAA',
      distanceLY: 3,
      energyCost: 4,
      durationSeconds: 180,
    },
    {
      legIndex: 1,
      fromNodeId: 'aaa',
      toNodeId: 'bbb',
      toNodeName: 'BBB',
      distanceLY: 3,
      energyCost: 4,
      durationSeconds: 180,
    },
  ],
  totalDistanceLY: 6,
  totalEnergyCost: 8,
  totalDurationSeconds: 360,
  canAfford: true,
  energyShortfall: 0,
});

function renderNav(overrides: Partial<Parameters<typeof NavTab>[0]> = {}) {
  const props = {
    nodes: NODES,
    edges: EDGES,
    currentLocationId: 'sol',
    activeRoute: ['aaa', 'bbb'],
    currentEnergy: 91.13415,
    maxEnergy: 100,
    summary: SUMMARY,
    onScanSystem: vi.fn(),
    ...overrides,
  };
  render(<NavTab {...props} />);
  return props;
}

describe('NavTab', () => {
  // jsdom has no ResizeObserver; the star map viewport hook needs one.
  beforeEach(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('puts the hop list in the Route sub-tab and draws route costs on the Chart canvas', async () => {
    renderNav();
    // Chart is the default sub-tab: no telemetry row, costs are canvas annotations.
    expect(screen.queryByTestId('route-telemetry-header')).not.toBeInTheDocument();
    expect(screen.getByText('4 EN')).toBeInTheDocument(); // cumulative at AAA
    expect(screen.getByText('8 EN')).toBeInTheDocument(); // cumulative at BBB
    expect(screen.getByText('8 EN · 6m')).toBeInTheDocument(); // totals under the final node
    expect(screen.queryByText('Anchored Itinerary (2 Hops)')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('radio', { name: 'Route' }));
    expect(screen.getByText('Anchored Itinerary (2 Hops)')).toBeInTheDocument();
  });

  it('supports a controlled sub-tab owned by the shell', async () => {
    const onSubTabChange = vi.fn();
    renderNav({ subTab: 'route', onSubTabChange });
    expect(screen.getByText('Anchored Itinerary (2 Hops)')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'Chart' }));
    expect(onSubTabChange).toHaveBeenCalledWith('chart');
  });

  it('marks cumulative costs past the current energy as unaffordable', () => {
    renderNav({ currentEnergy: 5 });
    expect(screen.getByText('4 EN')).toBeInTheDocument();
    const over = screen.getByText('8 EN');
    expect(over.getAttribute('fill')).toContain('--color-danger');
  });

  it('draws in-flight probes on the star map (launching lives in Cargo > Probes)', () => {
    renderNav({
      probeMarkers: [
        {
          id: 'p1',
          tierId: 'recon',
          fromNodeId: 'sol',
          toNodeId: 'aaa',
          progressRatio: 0.5,
          remainingLY: 8.5,
        },
      ],
    });
    expect(screen.getByTestId('probe-marker-recon')).toBeInTheDocument();
    expect(screen.getByTestId('probe-marker-readout')).toHaveTextContent('8.5 LY');
    expect(screen.queryByRole('button', { name: /^Launch Probe/ })).not.toBeInTheDocument();
  });

  it('draws the moving ship on the active lane while in transit, and a docked ship when parked', () => {
    renderNav({
      activeRoute: ['aaa'],
      activeTransit: { fromNodeId: 'sol', toNodeId: 'aaa', progressRatio: 0.5 },
    });
    expect(screen.getByTestId('transit-ship-marker')).toBeInTheDocument();
    expect(screen.getByTestId('transit-progress-readout')).toHaveTextContent('50%');
    expect(screen.queryByTestId('ship-stationary-indicator')).not.toBeInTheDocument();
  });

  it('shows the stationary ship indicator and no transit arrow when parked', () => {
    renderNav({ activeRoute: [], activeTransit: null });
    expect(screen.getByTestId('ship-stationary-indicator')).toBeInTheDocument();
    expect(screen.queryByTestId('transit-ship-marker')).not.toBeInTheDocument();
  });

  it('omits the Launch Probe control and markers when no probe view is given', () => {
    renderNav();
    expect(screen.queryByRole('region', { name: 'Launch Probe' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('probe-marker-recon')).not.toBeInTheDocument();
  });

  it('System Info tap on a node opens read-only telemetry', async () => {
    renderNav({ activeRoute: [] });
    await userEvent.click(screen.getByRole('button', { name: 'System Info' }));
    await userEvent.click(screen.getByLabelText('BBB'));

    expect(screen.getByText('System Telemetry', { exact: false })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Scan System/ })).not.toBeInTheDocument();
  });

  it('forwards itinerary removals to the shell callback', async () => {
    const onRemoveStopAtIndex = vi.fn();
    renderNav({ onRemoveStopAtIndex });
    await userEvent.click(screen.getByRole('radio', { name: 'Route' }));
    await userEvent.click(screen.getByRole('button', { name: 'Remove BBB' }));
    expect(onRemoveStopAtIndex).toHaveBeenCalledWith(1);
  });

  it('Close dismisses the inspected-system telemetry peek', async () => {
    renderNav({ activeRoute: [] });
    await userEvent.click(screen.getByRole('button', { name: 'System Info' }));
    await userEvent.click(screen.getByLabelText('BBB'));
    expect(screen.getByText('System Telemetry', { exact: false })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByText('System Telemetry', { exact: false })).not.toBeInTheDocument();
  });

  it('shows the Scan System CTA only for an unscanned current system and dispatches the scan', async () => {
    const props = renderNav({ activeRoute: [], isCurrentSystemScanned: false });
    await userEvent.click(screen.getByRole('button', { name: 'Scan System (5 EN)' }));
    expect(props.onScanSystem).toHaveBeenCalledTimes(1);
  });

  it('hides the Scan System CTA once the current system is scanned', () => {
    renderNav({ activeRoute: [], isCurrentSystemScanned: true });
    expect(screen.queryByRole('button', { name: /Scan System/ })).not.toBeInTheDocument();
  });

  it('disables the Scan System CTA when energy is below the scan cost', () => {
    renderNav({ activeRoute: [], isCurrentSystemScanned: false, currentEnergy: 4 });
    expect(screen.getByRole('button', { name: 'Scan System (5 EN)' })).toBeDisabled();
  });

  it('Edit Route tap forwards the node id to the route handler', async () => {
    const onEditModeNodeTap = vi.fn();
    renderNav({ activeRoute: [], onEditModeNodeTap });
    await userEvent.click(screen.getByLabelText('AAA'));
    expect(onEditModeNodeTap).toHaveBeenCalledWith('aaa');
  });

  it('shows the star map on Chart and the hop list on Route, inline in the tab', async () => {
    renderNav();
    expect(screen.getByTestId('star-map-canvas')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'Route' }));
    expect(screen.queryByTestId('star-map-canvas')).not.toBeInTheDocument();
    expect(screen.getByText('Anchored Itinerary (2 Hops)')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open Star Map' })).not.toBeInTheDocument();
  });

  it('has no Save Route / Load Route buttons', () => {
    renderNav();
    expect(screen.queryByRole('button', { name: /Save Route/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Load Route/ })).not.toBeInTheDocument();
  });

  it('Engage warp engages the route and Clear clears it', async () => {
    const onEngageWarp = vi.fn();
    const onClearRoute = vi.fn();
    renderNav({ onEngageWarp, onClearRoute });
    await userEvent.click(screen.getByRole('button', { name: 'Engage warp' }));
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(onEngageWarp).toHaveBeenCalledTimes(1);
    expect(onClearRoute).toHaveBeenCalledTimes(1);
  });

  it('disables Engage warp and Clear when no route is plotted', () => {
    renderNav({
      activeRoute: [],
      summary: { ...SUMMARY, legs: [], totalEnergyCost: 0, totalDurationSeconds: 0 },
    });
    expect(screen.getByRole('button', { name: 'Engage warp' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Clear' })).toBeDisabled();
  });

  it('disables Engage warp and explains the shortfall when the route is unaffordable', () => {
    renderNav({ summary: { ...SUMMARY, canAfford: false, energyShortfall: 2.4000000000000004 } });
    expect(screen.getByRole('button', { name: 'Engage warp' })).toBeDisabled();
    const hint = screen.getByText(/Insufficient Energy \(Need 3 EN/);
    expect(hint).toBeInTheDocument();
    expect(hint.textContent).not.toMatch(/\d+\.\d{2,}/);
  });

  it('shows the non-blocking route error hint from a rejected tap', () => {
    renderNav({ routeError: 'No direct charted hyperlane from SOL to BBB.' });
    expect(screen.getByText('No direct charted hyperlane from SOL to BBB.')).toBeInTheDocument();
  });

  it('pins every CTA in a dock outside the scrolling area, with Scan as the sole primary at the edge', () => {
    renderNav({
      activeRoute: [],
      isCurrentSystemScanned: false,
      summary: { ...SUMMARY, legs: [] },
    });
    const dock = screen.getByTestId('route-action-dock');
    const scroll = screen.getByTestId('nav-scroll-area');
    expect(scroll.contains(dock)).toBe(false);
    expect(dock).toContainElement(screen.getByRole('button', { name: 'Scan System (5 EN)' }));
    // Nothing to clear or fly yet: no disabled Clear / Engage warp clutter next to the Scan CTA.
    expect(screen.queryByRole('button', { name: 'Engage warp' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument();
  });

  it('keeps Scan primary and demotes Engage warp when a route is plotted from an unscanned system', () => {
    renderNav({ isCurrentSystemScanned: false });
    const dock = screen.getByTestId('route-action-dock');
    expect(dock).toContainElement(screen.getByRole('button', { name: 'Scan System (5 EN)' }));
    expect(dock).toContainElement(screen.getByRole('button', { name: 'Engage warp' }));
    expect(screen.getByRole('button', { name: 'Engage warp' }).className).not.toMatch(/bg-primary/);
  });

  it('explains why Scan is disabled when energy is short', () => {
    renderNav({ activeRoute: [], isCurrentSystemScanned: false, currentEnergy: 4 });
    expect(screen.getByText(/Not enough energy to scan/)).toBeInTheDocument();
  });
});
