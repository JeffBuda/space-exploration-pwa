import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ActionButton } from '@/components/elements/ActionButton';
import type { ActiveTransitVisual, RouteEdge, RouteSummary, StarNode } from '@/engine/mapTypes';
import type { RouteSheetView } from '@/lib/routeSheetView';
import { deepFreeze } from '@/test/deepFreeze';
import { SHEET_GUTTER_CLASS } from '@/lib/sheetDock';
import { recenterShip, stubPointerEvents } from '@/test/mapDom';
import { zoomMap } from '@/test/mapZoom';
import { richSystem, starMapDetail } from '@/test/mapDetailFixture';
import { MapStage, type MapStageProps } from './MapStage';
import type { TransitReadoutView } from './TransitReadout';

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
  sol: node('sol', 0, { isFrontier: true }),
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
  ],
  totalDistanceLY: 3,
  totalEnergyCost: 4,
  totalDurationSeconds: 180,
  canAfford: true,
  energyShortfall: 0,
});
const ROUTE_SHEET: RouteSheetView = {
  destination: 'AAA',
  hops: 1,
  energyCost: 4,
  duration: '3m',
  arriveWith: 87,
  safety: { tone: 'success', label: '✓ Safe lanes' },
  stakes: null,
  warpAvailable: true,
  blockedReason: null,
};

type StageOverrides = Partial<MapStageProps>;

const TRANSIT: ActiveTransitVisual = { fromNodeId: 'sol', toNodeId: 'aaa', progressRatio: 0.5 };
const READOUT: TransitReadoutView = {
  toName: 'Aaa',
  energyCost: 5,
  arrivesIn: '2:57',
  arrivalClock: '7:42 PM',
};

function renderStage(overrides: StageOverrides = {}) {
  const props: MapStageProps = {
    nodes: NODES,
    edges: EDGES,
    currentLocationId: 'sol',
    routeAnchorId: 'sol',
    activeRoute: ['aaa'],
    onEditModeNodeTap: vi.fn(),
    ...overrides,
  };
  render(<MapStage {...props}>{overrides.children}</MapStage>);
  return props;
}

const IOS = { width: 390, height: 844 };

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private readonly cb: ResizeObserverCallback) {}
      observe() {
        this.cb([{ contentRect: IOS } as ResizeObserverEntry], this);
      }
      unobserve() {}
      disconnect() {}
    }
  );
  stubPointerEvents();
});
afterEach(() => vi.unstubAllGlobals());

const modeButton = (name: 'Edit' | 'View') => screen.getByRole('button', { name });

describe('MapStage mode toggle', () => {
  it('starts in Edit and forwards a star tap to the route planner', async () => {
    const props = renderStage({ activeRoute: [] });
    expect(modeButton('Edit')).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByLabelText('AAA'));
    expect(props.onEditModeNodeTap).toHaveBeenCalledWith('aaa');
  });

  it('Inspect reads a star without touching the route', async () => {
    const props = renderStage({ onClearRoute: vi.fn() });
    await userEvent.click(modeButton('View'));
    await userEvent.click(screen.getByLabelText('BBB'));
    const peek = screen.getByTestId('system-info-peek');
    expect(peek).toHaveTextContent('System Telemetry (View — Route Locked)');
    expect(peek).toHaveTextContent('BBB');
    expect(props.onEditModeNodeTap).not.toHaveBeenCalled();
    expect(props.onClearRoute).not.toHaveBeenCalled();
  });

  it('toggling the mode back and forth keeps the planned route on the map', async () => {
    const props = renderStage({ routeSheet: ROUTE_SHEET, summary: SUMMARY, onClearRoute: vi.fn() });
    await userEvent.click(modeButton('View'));
    await userEvent.click(modeButton('Edit'));
    expect(screen.getByRole('button', { name: /Route to AAA/ })).toBeInTheDocument();
    expect(props.onClearRoute).not.toHaveBeenCalled();
    expect(props.onEditModeNodeTap).not.toHaveBeenCalled();
  });

  it('closes the telemetry peek from its Close button', async () => {
    renderStage();
    await userEvent.click(modeButton('View'));
    await userEvent.click(screen.getByLabelText('BBB'));
    await userEvent.click(screen.getByRole('button', { name: 'Close system telemetry' }));
    expect(screen.queryByTestId('system-info-peek')).not.toBeInTheDocument();
  });
});

describe('MapStage frontier guard', () => {
  it('tags a far unscanned star as Frontier but never the ship’s own system', async () => {
    renderStage();
    await userEvent.click(modeButton('View'));
    await userEvent.click(screen.getByLabelText('BBB'));
    expect(
      within(screen.getByTestId('system-info-peek')).getByText('Frontier')
    ).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText('SOL (Current Location)'));
    const peek = screen.getByTestId('system-info-peek');
    expect(peek).toHaveTextContent('SOL');
    expect(within(peek).queryByText('Frontier')).not.toBeInTheDocument();
  });
});

describe('MapStage inspect-first taps on the ship’s own system', () => {
  it('zooms to the system’s orbits instead of editing the route', async () => {
    const props = renderStage({ frameSystemId: 'sol' });
    await userEvent.click(screen.getByLabelText('SOL (Current Location)'));
    expect(screen.getByTestId('star-map-canvas')).toHaveAttribute('data-zoom-tier', 'deep');
    expect(props.onEditModeNodeTap).not.toHaveBeenCalled();
  });

  it('opens already framed on the ship’s system at the deep tier', () => {
    renderStage({ frameSystemId: 'sol' });
    expect(screen.getByTestId('star-map-canvas')).toHaveAttribute('data-zoom-tier', 'deep');
  });

  it('still routes a tap on the ship’s system when nothing inspects it (underway)', async () => {
    const props = renderStage();
    await userEvent.click(screen.getByLabelText('SOL (Current Location)'));
    expect(props.onEditModeNodeTap).toHaveBeenCalledWith('sol');
  });

  it('offers Scan System in the peek while unscanned, as the one primary action', async () => {
    const onScanSystem = vi.fn();
    renderStage({
      nodePeek: { onScanSystem, isCurrentSystemScanned: false, currentEnergy: 50 },
    });
    await userEvent.click(modeButton('View'));
    await userEvent.click(screen.getByLabelText('SOL (Current Location)'));
    const peek = within(screen.getByTestId('system-info-peek'));
    const scan = peek.getByRole('button', { name: 'Scan System (5 EN)' });
    expect(scan.className).toContain('bg-primary');
    await userEvent.click(scan);
    expect(onScanSystem).toHaveBeenCalledTimes(1);
  });

  it('hides Scan System once the system is scanned', async () => {
    renderStage({
      nodePeek: { onScanSystem: vi.fn(), isCurrentSystemScanned: true, currentEnergy: 50 },
    });
    await userEvent.click(modeButton('View'));
    await userEvent.click(screen.getByLabelText('SOL (Current Location)'));
    expect(screen.queryByRole('button', { name: /Scan System/ })).not.toBeInTheDocument();
  });

  it('disables the peek’s Scan System while energy is short', async () => {
    renderStage({
      nodePeek: { onScanSystem: vi.fn(), isCurrentSystemScanned: false, currentEnergy: 4 },
    });
    await userEvent.click(modeButton('View'));
    await userEvent.click(screen.getByLabelText('SOL (Current Location)'));
    expect(screen.getByRole('button', { name: 'Scan System (5 EN)' })).toBeDisabled();
  });
});

describe('MapStage route footer', () => {
  it('shows the rejected-tap hint and the route peek under the map, outside the canvas', async () => {
    const onEngageWarp = vi.fn();
    renderStage({
      routeError: 'No direct charted hyperlane from SOL to BBB.',
      routeSheet: ROUTE_SHEET,
      summary: SUMMARY,
      anchorNode: NODES.sol,
      onRemoveStopAtIndex: vi.fn(),
      onEngageWarp,
    });
    const footer = screen.getByTestId('map-stage-footer');
    expect(footer).toHaveTextContent('No direct charted hyperlane');
    const canvas = screen.getByTestId('star-map-canvas');
    expect(canvas.contains(footer)).toBe(false);
    await userEvent.click(within(footer).getByRole('button', { name: /Route to AAA/ }));
    const sheet = within(screen.getByRole('dialog'));
    await userEvent.click(sheet.getByRole('button', { name: 'Begin Transit' }));
    expect(onEngageWarp).toHaveBeenCalledTimes(1);
  });

  it('lists the stops in the route sheet with a Remove button per stop', async () => {
    const onRemoveStopAtIndex = vi.fn();
    renderStage({
      routeSheet: ROUTE_SHEET,
      summary: SUMMARY,
      anchorNode: NODES.sol,
      onRemoveStopAtIndex,
    });
    await userEvent.click(screen.getByRole('button', { name: /Route to AAA/ }));
    const sheet = within(screen.getByRole('dialog'));
    expect(sheet.getByText('3 LY · 4 EN · 3m')).toBeInTheDocument();
    await userEvent.click(sheet.getByRole('button', { name: 'Remove AAA' }));
    expect(onRemoveStopAtIndex).toHaveBeenCalledWith(0);
  });

  it('draws nothing under the map when there is no route and no error', () => {
    renderStage({ activeRoute: [] });
    expect(screen.getByTestId('map-stage-footer')).toBeEmptyDOMElement();
  });
});

describe('MapStage map layers', () => {
  it('draws in-flight probes and the moving ship', () => {
    renderStage({
      probeMarkers: [
        {
          id: 'p1',
          tierId: 'recon_mk1',
          fromNodeId: 'sol',
          toNodeId: 'aaa',
          progressRatio: 0.5,
          remainingLY: 8.5,
        },
      ],
      activeTransit: { fromNodeId: 'sol', toNodeId: 'aaa', progressRatio: 0.5 },
    });
    expect(screen.getByTestId('probe-marker-recon_mk1')).toBeInTheDocument();
    expect(screen.getByTestId('transit-ship-marker')).toBeInTheDocument();
    expect(screen.getByTestId('transit-progress-readout')).toHaveTextContent('50%');
  });

  it('shows the stationary ship when parked', () => {
    renderStage({ activeRoute: [], activeTransit: null });
    expect(screen.getByTestId('ship-stationary-indicator')).toBeInTheDocument();
  });

  it('draws the sheet over the stage, outside the map canvas', () => {
    renderStage({ children: <p>the sheet</p> });
    const stage = screen.getByTestId('map-stage');
    expect(within(stage).getByText('the sheet')).toBeInTheDocument();
    expect(screen.getByTestId('star-map-canvas').contains(screen.getByText('the sheet'))).toBe(
      false
    );
  });
});

describe('MapStage while a blocking sheet holds the ship', () => {
  it('makes the map inert and disables the mode toggle, leaving the sheet live', () => {
    renderStage({ locked: true, children: <ActionButton type="button">Take Off</ActionButton> });
    expect(screen.getByTestId('star-map-canvas').closest('[inert]')).not.toBeNull();
    expect(modeButton('Edit')).toBeDisabled();
    expect(modeButton('View')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Take Off' }).closest('[inert]')).toBeNull();
  });

  it('leaves the map live when not locked', () => {
    renderStage();
    expect(screen.getByTestId('star-map-canvas').closest('[inert]')).toBeNull();
    expect(modeButton('Edit')).toBeEnabled();
  });
});

describe('MapStage with a dismissible sheet open', () => {
  const stubDesktop = (matches: boolean) =>
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    );
  afterEach(() => vi.unstubAllGlobals());

  it('is inert on a phone, where the sheet covers the map', () => {
    stubDesktop(false);
    renderStage({ covered: true });
    expect(screen.getByTestId('star-map-canvas').closest('[inert]')).not.toBeNull();
  });

  it('stays live on desktop and keeps its controls clear of the docked sheet', () => {
    stubDesktop(true);
    renderStage({ covered: true });
    expect(screen.getByTestId('star-map-canvas').closest('[inert]')).toBeNull();
    expect(screen.getByRole('button', { name: 'Zoom in' })).toBeEnabled();
    expect(
      screen.getByRole('button', { name: 'Zoom in' }).closest(`.${CSS.escape(SHEET_GUTTER_CLASS)}`)
    ).not.toBeNull();
  });

  it.each([true, false])('draws the warp countdown under the ship (desktop: %s)', (desktop) => {
    stubDesktop(desktop);
    renderStage({ activeTransit: TRANSIT, transitReadout: READOUT });
    const ship = screen.getByTestId('transit-ship-marker');
    expect(within(ship).getByTestId('transit-info')).toHaveTextContent('Warp to Aaa');
    expect(within(ship).getByText('Arrives in 2:57')).toBeInTheDocument();
    expect(screen.getAllByTestId('transit-info')).toHaveLength(1);
  });

  it('keeps the countdown out of the desktop toolbar', () => {
    stubDesktop(true);
    renderStage({ activeTransit: TRANSIT, transitReadout: READOUT });
    const toolbar = screen.getByRole('button', { name: 'Zoom in' }).closest('div.justify-between');
    expect(toolbar).not.toContainElement(screen.getByTestId('transit-info'));
  });

  it('stays inert on a phone while the sheet is locked', () => {
    stubDesktop(false);
    renderStage({ covered: true, locked: true });
    expect(screen.getByTestId('star-map-canvas').closest('[inert]')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeDisabled();
  });

  it('stays live on desktop while the sheet is locked: zoom and charting both work', async () => {
    stubDesktop(true);
    const props = renderStage({ covered: true, locked: true, activeRoute: [] });
    expect(screen.getByTestId('star-map-canvas').closest('[inert]')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    await userEvent.click(screen.getByLabelText('AAA'));
    expect(props.onEditModeNodeTap).toHaveBeenCalledWith('aaa');
  });
});

const STATUS = {
  label: 'In orbit',
  tone: 'neutral' as const,
  place: 'Aster · SOL',
  canDo: ['Land'],
  chartNote: 'Click any known star to chart a course.',
};

describe('MapStage on the desktop deck', () => {
  beforeEach(() =>
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    )
  );

  it('has one interaction: no Edit / View switch, and a star tap charts and pins its telemetry', async () => {
    const props = renderStage({ activeRoute: [] });
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'View' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByLabelText('AAA'));
    expect(props.onEditModeNodeTap).toHaveBeenCalledWith('aaa');
    const inspector = screen.getByTestId('map-inspector');
    expect(inspector).toHaveTextContent('AAA');
    expect(inspector).not.toHaveAttribute('data-preview');
    expect(inspector).not.toHaveTextContent('Route Locked');
  });

  it('previews a hovered star without charting, then falls back to the pinned one', async () => {
    const props = renderStage({ activeRoute: [] });
    await userEvent.hover(screen.getByLabelText('BBB'));
    expect(screen.getByTestId('map-inspector')).toHaveTextContent('BBB');
    expect(screen.getByTestId('map-inspector')).toHaveAttribute('data-preview', 'true');
    expect(props.onEditModeNodeTap).not.toHaveBeenCalled();
    await userEvent.unhover(screen.getByLabelText('BBB'));
    expect(screen.queryByTestId('map-inspector')).not.toBeInTheDocument();
  });

  it('floats the ship status, open, over the map and the course controls under it', () => {
    renderStage({
      shipStatus: STATUS,
      courseDock: <ActionButton>Begin Transit</ActionButton>,
      locked: true,
    });
    expect(screen.getByTestId('ship-status')).toHaveTextContent('In orbit');
    expect(screen.getByTestId('ship-status')).toHaveTextContent(STATUS.chartNote);
    const dock = screen.getByRole('button', { name: 'Begin Transit' });
    expect(dock.closest('[inert]')).toBeNull();
  });

  it('offers Show whole chart', () => {
    renderStage();
    fireEvent.click(screen.getByRole('button', { name: 'Show whole chart' }));
    expect(screen.getByTestId('star-map-canvas')).toBeInTheDocument();
  });
});

describe('MapStage on a phone', () => {
  it('shows the status card collapsed, with the badge key once it opens', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    );
    renderStage({
      shipStatus: { ...STATUS, label: 'In orbit', place: 'Aster · SOL' },
      nodeBadges: {
        aaa: [{ kind: 'colony', tone: 'success', count: 1, summary: '1 colony', lines: ['x'] }],
      },
    });
    const card = screen.getByTestId('ship-status');
    expect(card).toHaveTextContent('Aster · SOL');
    expect(card).not.toHaveTextContent(STATUS.chartNote);
    expect(screen.queryByTestId('map-badge-key')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Show ship status details' }));
    expect(screen.getByTestId('map-badge-key')).toHaveTextContent('Mining colony');
  });

  it('gives way to the warp readout the map already carries', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    );
    renderStage({ shipStatus: STATUS, activeTransit: TRANSIT, transitReadout: READOUT });
    expect(screen.getByTestId('transit-info')).toBeInTheDocument();
    expect(screen.queryByTestId('ship-status')).not.toBeInTheDocument();
  });

  it('draws badges on a star and describes them on it', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    );
    renderStage({
      nodeBadges: {
        aaa: [
          {
            kind: 'delivery',
            tone: 'info',
            count: 2,
            summary: '2 deliveries due',
            lines: ['a', 'b'],
          },
        ],
      },
    });
    expect(screen.getByRole('button', { name: 'AAA' })).toHaveAccessibleDescription(
      '2 deliveries due'
    );
    expect(screen.getByTestId('map-badge-delivery')).toBeInTheDocument();
    expect(screen.getByTestId('map-badge-count-delivery')).toHaveTextContent('2');
  });

  it('keeps the course dock and the fit control off the map', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    );
    renderStage({
      courseDock: <ActionButton>Begin Transit</ActionButton>,
    });
    expect(screen.queryByRole('button', { name: 'Begin Transit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show whole chart' })).not.toBeInTheDocument();
    expect(modeButton('Edit')).toBeInTheDocument();
  });
});

describe('MapStage deep zoom', () => {
  const DETAIL = starMapDetail([richSystem('sol')]);

  function zoomToDeep() {
    for (let i = 0; i < 40; i++) {
      if (screen.getByTestId('star-map-canvas').getAttribute('data-zoom-tier') === 'deep') return;
      zoomMap('in');
    }
  }

  it('gives every body, moon and the Spaceport a 44px touch target', () => {
    renderStage({ detail: DETAIL, onSelectBody: vi.fn() });
    zoomToDeep();
    const targets = screen.getAllByTestId('map-hit-target');
    expect(targets).toHaveLength(5);
    for (const rect of targets) {
      expect(Number(rect.getAttribute('width'))).toBeGreaterThanOrEqual(44);
      expect(Number(rect.getAttribute('height'))).toBeGreaterThanOrEqual(44);
    }
  });

  it('tapping a body of the ship’s own system picks it and edits no route', () => {
    const onSelectBody = vi.fn();
    const props = renderStage({ detail: DETAIL, onSelectBody });
    zoomToDeep();
    fireEvent.click(screen.getByRole('button', { name: 'Inspect Aster I' }));
    expect(onSelectBody).toHaveBeenCalledWith('sol-a1');
    expect(props.onEditModeNodeTap).not.toHaveBeenCalled();
  });

  it('tapping the Spaceport opens the system’s telemetry peek', () => {
    renderStage({ detail: DETAIL, onSelectBody: vi.fn() });
    zoomToDeep();
    fireEvent.click(screen.getByRole('button', { name: 'Inspect SOL Spaceport' }));
    expect(screen.getByTestId('system-info-peek')).toBeInTheDocument();
  });

  it('tapping empty space clears the picked body', () => {
    const onSelectBody = vi.fn();
    renderStage({ detail: DETAIL, onSelectBody });
    fireEvent.pointerUp(screen.getByTestId('star-map-viewport'));
    expect(onSelectBody).toHaveBeenCalledWith(null);
  });

  it('lights the picked body’s ring and dims the rest', () => {
    renderStage({ detail: DETAIL, selectedBodyId: 'sol-a1', onSelectBody: vi.fn() });
    zoomToDeep();
    expect(screen.getAllByTestId('map-body-selected')).toHaveLength(1);
  });

  it('zooms the map to the ship’s system from the toolbar', () => {
    renderStage({ detail: DETAIL });
    recenterShip();
    const focus = screen.getByRole('button', { name: 'Zoom to system orbit' });
    fireEvent.click(focus);
    expect(screen.getByTestId('star-map-canvas')).toHaveAttribute('data-zoom-tier', 'deep');
    expect(focus).toBeDisabled();
  });
});
