import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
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

  it('renders the engine-supplied itinerary summary (hops, cost) instead of a legacy fallback', () => {
    renderNav();
    expect(screen.getByText('Anchored Itinerary (2 Hops)')).toBeInTheDocument();
    expect(screen.getByText('8 / 91 EN')).toBeInTheDocument(); // energy floored like the HUD
  });

  it('shows the Launch Probe control and draws in-flight probes on the star map', async () => {
    const onLaunch = vi.fn();
    renderNav({
      probeLaunch: {
        owned: { recon: 1, survey: 0 },
        activeCount: 1,
        getLaunchError: () => null,
        onLaunch,
      },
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
    await userEvent.click(screen.getByRole('button', { name: /^Launch Probe/ }));
    await userEvent.click(screen.getByRole('button', { name: /Launch N/ }));
    expect(onLaunch).toHaveBeenCalledWith('recon', 'N');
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

  it('lays out the star map first, then the hop list, inline in the tab', () => {
    renderNav();
    const canvas = screen.getByTestId('star-map-canvas');
    const itinerary = screen.getByText('Anchored Itinerary (2 Hops)');
    expect(
      canvas.compareDocumentPosition(itinerary) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Open Star Map' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();
  });

  it('Set course stores the planned course and Clear empties it', async () => {
    const onSaveCourse = vi.fn();
    const onClearRoute = vi.fn();
    renderNav({ onSaveCourse, onClearRoute });
    await userEvent.click(screen.getByRole('button', { name: 'Set course' }));
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(onSaveCourse).toHaveBeenCalledTimes(1);
    expect(onClearRoute).toHaveBeenCalledTimes(1);
  });

  it('Begin Transit executes the planned course', async () => {
    const onEngageWarp = vi.fn();
    renderNav({ onEngageWarp });
    await userEvent.click(screen.getByRole('button', { name: 'Begin Transit' }));
    expect(onEngageWarp).toHaveBeenCalledTimes(1);
  });

  it('disables Set course, Clear and Begin Transit when no course is plotted', () => {
    renderNav({
      activeRoute: [],
      summary: { ...SUMMARY, legs: [], totalEnergyCost: 0, totalDurationSeconds: 0 },
    });
    expect(screen.getByRole('button', { name: 'Set course' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Clear' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Begin Transit' })).toBeDisabled();
  });

  it('keeps Set course and Clear live for a stored course whose legs do not resolve', async () => {
    const onClearRoute = vi.fn();
    renderNav({ activeRoute: ['zzz'], summary: { ...SUMMARY, legs: [] }, onClearRoute });
    expect(screen.getByRole('button', { name: 'Set course' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Begin Transit' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(onClearRoute).toHaveBeenCalledTimes(1);
  });

  it('keeps the chart actions but omits Begin Transit where warp is not allowed (orbit, underway)', () => {
    renderNav({ warpAvailable: false });
    expect(screen.getByRole('button', { name: 'Set course' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Clear' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Begin Transit' })).not.toBeInTheDocument();
  });

  it('disables Begin Transit and explains the shortfall when the route is unaffordable', () => {
    renderNav({ summary: { ...SUMMARY, canAfford: false, energyShortfall: 2.4000000000000004 } });
    expect(screen.getByRole('button', { name: 'Begin Transit' })).toBeDisabled();
    const hint = screen.getByText(/Insufficient Energy \(Need 3 EN/);
    expect(hint).toBeInTheDocument();
    expect(hint.textContent).not.toMatch(/\d+\.\d{2,}/);
  });

  it('shows the non-blocking route error hint from a rejected tap', () => {
    renderNav({ routeError: 'No direct charted hyperlane from SOL to BBB.' });
    expect(screen.getByText('No direct charted hyperlane from SOL to BBB.')).toBeInTheDocument();
  });

  it('pins the route summary and error outside the scrolling map area (UX-01)', async () => {
    const onEngageWarp = vi.fn();
    const onClearRoute = vi.fn();
    renderNav({
      routeError: 'No direct charted hyperlane from SOL to BBB.',
      routeSheet: {
        destination: 'BBB',
        hops: 2,
        energyCost: 8,
        duration: '6m',
        arriveWith: 92,
        safety: { tone: 'success', label: 'Safe lane' },
        stakes: null,
        warpAvailable: true,
        blockedReason: null,
      },
      onEngageWarp,
      onClearRoute,
    });
    const scroll = screen.getByTestId('nav-scroll-area');
    const peek = screen.getByRole('button', { name: /Route to BBB/ });
    expect(scroll.contains(peek)).toBe(false);
    expect(scroll.contains(screen.getByText(/No direct charted hyperlane/))).toBe(false);
    expect(scroll.contains(screen.getByTestId('route-action-dock'))).toBe(false);
    // The pinned peek still drives the route sheet's actions.
    await userEvent.click(peek);
    const sheet = await screen.findByRole('dialog');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Begin Transit' }));
    expect(onEngageWarp).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: /Route to BBB/ }));
    const sheetAgain = await screen.findByRole('dialog');
    await userEvent.click(within(sheetAgain).getByRole('button', { name: 'Clear' }));
    expect(onClearRoute).toHaveBeenCalledTimes(1);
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
    // Nothing to set, clear or fly yet: no disabled course clutter next to the Scan CTA.
    expect(screen.queryByRole('button', { name: 'Set course' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Begin Transit' })).not.toBeInTheDocument();
  });

  it('keeps Scan primary and demotes Begin Transit when a route is plotted from an unscanned system', () => {
    renderNav({ isCurrentSystemScanned: false });
    const dock = screen.getByTestId('route-action-dock');
    expect(dock).toContainElement(screen.getByRole('button', { name: 'Scan System (5 EN)' }));
    expect(dock).toContainElement(screen.getByRole('button', { name: 'Begin Transit' }));
    expect(screen.getByRole('button', { name: 'Begin Transit' }).className).not.toMatch(
      /bg-primary/
    );
  });

  it('explains why Scan is disabled when energy is short', () => {
    renderNav({ activeRoute: [], isCurrentSystemScanned: false, currentEnergy: 4 });
    expect(screen.getByText(/Not enough energy to scan/)).toBeInTheDocument();
  });

  it('shows the locked destination as the origin while underway, with no origin scan note', () => {
    renderNav({
      currentLocationId: 'sol',
      routeAnchorId: 'aaa',
      activeRoute: [],
      activeTransit: { fromNodeId: 'sol', toNodeId: 'aaa', progressRatio: 0.5 },
      isCurrentSystemScanned: false,
      summary: { ...SUMMARY, legs: [] },
    });
    expect(screen.getByText('Origin').parentElement).toHaveTextContent('AAA');
    expect(screen.getByText(/Tap a system connected to AAA/)).toBeInTheDocument();
    expect(screen.queryByText(/Outgoing routes from/)).not.toBeInTheDocument();
  });

  it('shows the current system as the origin while parked and notes when it is uncharted', () => {
    renderNav({
      activeRoute: [],
      isCurrentSystemScanned: false,
      summary: { ...SUMMARY, legs: [] },
    });
    expect(screen.getByText('Origin').parentElement).toHaveTextContent('SOL');
    expect(screen.getByText(/Tap a system connected to SOL/)).toBeInTheDocument();
    expect(screen.getByText(/Outgoing routes from SOL are uncharted/)).toBeInTheDocument();
  });
});

describe('NavTab sections (phone sub-tabs)', () => {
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

  const PROBE = {
    owned: { recon: 1, survey: 0 },
    activeCount: 0,
    getLaunchError: () => null,
    onLaunch: vi.fn(),
  };

  it('the map section shows the star map alone', () => {
    renderNav({ section: 'map', probeLaunch: PROBE });
    expect(screen.getByTestId('star-map-canvas')).toBeInTheDocument();
    expect(screen.queryByText('Anchored Itinerary (2 Hops)')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Launch Probe/ })).not.toBeInTheDocument();
  });

  it('the route section shows the hop list and keeps the route actions pinned', () => {
    renderNav({ section: 'route', probeLaunch: PROBE });
    expect(screen.getByText('Anchored Itinerary (2 Hops)')).toBeInTheDocument();
    expect(screen.queryByTestId('star-map-canvas')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Launch Probe/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Begin Transit' })).toBeInTheDocument();
  });

  it('the probe section shows the launcher alone', () => {
    renderNav({ section: 'probe', probeLaunch: PROBE });
    expect(screen.getByRole('button', { name: /^Launch Probe/ })).toBeInTheDocument();
    expect(screen.queryByTestId('star-map-canvas')).not.toBeInTheDocument();
    expect(screen.queryByText('Anchored Itinerary (2 Hops)')).not.toBeInTheDocument();
  });
});
