import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ActionButton } from '@/components/elements/ActionButton';
import type { ActiveTransitVisual, RouteEdge, RouteSummary, StarNode } from '@/engine/mapTypes';
import type { RouteSheetView } from '@/lib/routeSheetView';
import { useMapSelection } from '@/hooks/useMapSelection';
import { bodySelection, systemSelection } from '@/lib/mapSelection';
import type { DescribeSelection } from '@/lib/stageSelection';
import { deepFreeze } from '@/test/deepFreeze';
import { selectionControlFixture, systemSheetFixture } from '@/test/selectionSheetFixture';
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
  bodyCount: 2,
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

/** What the sheet would show: the star's name and, on a phone, one button that charts it. */
function describeStub(onChart: (nodeId: string) => void): DescribeSelection {
  return (selection, options) => {
    const name = selection.kind === 'body' ? selection.bodyId : NODES[selection.systemId].name;
    return systemSheetFixture({
      key: `${selection.kind}:${name}`,
      title: name,
      action:
        options.preview || options.desktop
          ? undefined
          : {
              label: 'Chart course',
              ariaLabel: `Chart course to ${name}`,
              onPress: () => onChart(selection.systemId),
            },
    });
  };
}

/** MapStage with a live selection, as the shell gives it. */
function StageWithSelection(props: Omit<MapStageProps, 'selection'>) {
  const selection = useMapSelection('STAR_SYSTEM_HUB');
  return <MapStage {...props} selection={selection} />;
}

function renderStage(overrides: StageOverrides = {}) {
  const onEditModeNodeTap = vi.fn<(nodeId: string) => void>();
  const props: MapStageProps = {
    nodes: NODES,
    edges: EDGES,
    currentLocationId: 'sol',
    routeAnchorId: 'sol',
    activeRoute: ['aaa'],
    onEditModeNodeTap,
    selection: selectionControlFixture(),
    describeSelection: describeStub((id) => onEditModeNodeTap(id)),
    ...overrides,
  };
  render(<MapStage {...props}>{overrides.children}</MapStage>);
  return props;
}

/** Like `renderStage`, but the tapped star stays selected, so the sheet can be read and pressed. */
function renderSelectingStage(overrides: Omit<StageOverrides, 'selection'> = {}) {
  const onEditModeNodeTap = vi.fn<(nodeId: string) => void>();
  const props: Omit<MapStageProps, 'selection'> = {
    nodes: NODES,
    edges: EDGES,
    currentLocationId: 'sol',
    routeAnchorId: 'sol',
    activeRoute: ['aaa'],
    onEditModeNodeTap,
    describeSelection: describeStub((id) => onEditModeNodeTap(id)),
    ...overrides,
  };
  render(<StageWithSelection {...props}>{overrides.children}</StageWithSelection>);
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

const sheetOf = (name: string) => screen.queryByRole('region', { name: `${name} details` });

describe('MapStage selection', () => {
  it('a tap on a star selects it and charts nothing', async () => {
    const props = renderSelectingStage({ activeRoute: [] });
    expect(sheetOf('AAA')).not.toBeInTheDocument();
    await userEvent.click(screen.getByLabelText('AAA'));
    expect(sheetOf('AAA')).toBeInTheDocument();
    expect(props.onEditModeNodeTap).not.toHaveBeenCalled();
  });

  it('draws the sheet inside the map column, and the sheet’s button commits then closes it', async () => {
    const props = renderSelectingStage({ activeRoute: [] });
    await userEvent.click(screen.getByLabelText('AAA'));
    const slot = screen.getByTestId('selection-sheet-slot');
    expect(slot).toContainElement(sheetOf('AAA'));
    await userEvent.click(screen.getByRole('button', { name: 'Chart course to AAA' }));
    expect(props.onEditModeNodeTap).toHaveBeenCalledWith('aaa');
    expect(sheetOf('AAA')).not.toBeInTheDocument();
  });

  it('replaces the sheet when another star is tapped', async () => {
    renderSelectingStage();
    await userEvent.click(screen.getByLabelText('AAA'));
    await userEvent.click(screen.getByLabelText('BBB'));
    expect(sheetOf('AAA')).not.toBeInTheDocument();
    expect(sheetOf('BBB')).toBeInTheDocument();
  });

  it('closes from its close button', async () => {
    renderSelectingStage();
    await userEvent.click(screen.getByLabelText('BBB'));
    await userEvent.click(screen.getByRole('button', { name: 'Close BBB' }));
    expect(sheetOf('BBB')).not.toBeInTheDocument();
  });

  it('closes when empty space is tapped', async () => {
    renderSelectingStage();
    await userEvent.click(screen.getByLabelText('BBB'));
    fireEvent.pointerUp(screen.getByTestId('star-map-viewport'));
    expect(sheetOf('BBB')).not.toBeInTheDocument();
  });

  it('rings the selected star', async () => {
    renderSelectingStage();
    await userEvent.click(screen.getByLabelText('BBB'));
    expect(screen.getAllByTestId('map-inspected-ring')).toHaveLength(1);
  });

  it('draws no sheet while a blocking sheet holds the map inert', () => {
    renderStage({ locked: true, selection: selectionControlFixture(systemSelection('aaa')) });
    expect(sheetOf('AAA')).not.toBeInTheDocument();
  });

  it('draws no sheet while a dismissible sheet covers the map', () => {
    renderStage({ covered: true, selection: selectionControlFixture(systemSelection('aaa')) });
    expect(sheetOf('AAA')).not.toBeInTheDocument();
  });

  it('draws the sheet when it is selected and the map is live', () => {
    renderStage({ selection: selectionControlFixture(systemSelection('aaa')) });
    expect(sheetOf('AAA')).toBeInTheDocument();
  });
});

describe('MapStage taps on the ship’s own system', () => {
  it('at a hub frames the system’s orbits and selects it, without charting', async () => {
    const props = renderSelectingStage({ frameSystemId: 'sol' });
    await userEvent.click(screen.getByLabelText('SOL (Current Location)'));
    expect(screen.getByTestId('star-map-canvas')).toHaveAttribute('data-zoom-tier', 'deep');
    expect(sheetOf('SOL')).toBeInTheDocument();
    expect(props.onEditModeNodeTap).not.toHaveBeenCalled();
  });

  it('opens already framed on the ship’s system at the deep tier', () => {
    renderStage({ frameSystemId: 'sol' });
    expect(screen.getByTestId('star-map-canvas')).toHaveAttribute('data-zoom-tier', 'deep');
  });

  it('away from a hub only selects it: the course is not cleared', async () => {
    const props = renderSelectingStage();
    await userEvent.click(screen.getByLabelText('SOL (Current Location)'));
    expect(sheetOf('SOL')).toBeInTheDocument();
    expect(props.onEditModeNodeTap).not.toHaveBeenCalled();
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
          name: 'Aldrin-1',
          tierId: 'recon_mk1',
          faulted: false,
          fromNodeId: 'sol',
          toNodeId: 'aaa',
          progressRatio: 0.5,
          remainingLY: 8.5,
          etaSeconds: 40,
          systemsCount: 0,
          bodiesCount: 0,
          elementsCount: 0,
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
  it('makes the map inert, leaving the sheet live', () => {
    renderStage({ locked: true, children: <ActionButton type="button">Take Off</ActionButton> });
    expect(screen.getByTestId('star-map-canvas').closest('[inert]')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Take Off' }).closest('[inert]')).toBeNull();
  });

  it('leaves the map live when not locked', () => {
    renderStage();
    expect(screen.getByTestId('star-map-canvas').closest('[inert]')).toBeNull();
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

  it('has one interaction: a star click charts and pins its card, with no bottom sheet', async () => {
    const props = renderSelectingStage({ activeRoute: [] });
    await userEvent.click(screen.getByLabelText('AAA'));
    expect(props.onEditModeNodeTap).toHaveBeenCalledWith('aaa');
    const inspector = screen.getByTestId('map-inspector');
    expect(inspector).toHaveTextContent('AAA');
    expect(inspector).not.toHaveAttribute('data-preview');
    expect(screen.queryByTestId('selection-sheet-slot')).not.toBeInTheDocument();
    expect(
      within(inspector).queryByRole('button', { name: /Chart course/ })
    ).not.toBeInTheDocument();
  });

  it('frames the ship’s own system without charting it, and still pins its card', async () => {
    const props = renderSelectingStage({ frameSystemId: 'sol' });
    await userEvent.click(screen.getByLabelText('SOL (Current Location)'));
    expect(props.onEditModeNodeTap).not.toHaveBeenCalled();
    expect(screen.getByTestId('map-inspector')).toHaveTextContent('SOL');
  });

  it('previews a hovered star without charting, then falls back to the pinned one', async () => {
    const props = renderSelectingStage({ activeRoute: [] });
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

const stubPhone = () =>
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  );

describe('MapStage on a phone', () => {
  it('has no ship status card: its ship button and the selection sheet say the same', () => {
    stubPhone();
    renderStage({ shipStatus: STATUS, nodeBadges: {} });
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
    expect(screen.getByTestId('map-side-rail')).toBeInTheDocument();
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
    renderStage({ detail: DETAIL });
    zoomToDeep();
    const targets = screen.getAllByTestId('map-hit-target');
    expect(targets).toHaveLength(5);
    for (const rect of targets) {
      expect(Number(rect.getAttribute('width'))).toBeGreaterThanOrEqual(44);
      expect(Number(rect.getAttribute('height'))).toBeGreaterThanOrEqual(44);
    }
  });

  it('tapping a body of the ship’s own system at a hub selects it and charts nothing', () => {
    const selection = selectionControlFixture();
    const props = renderStage({ detail: DETAIL, selection, frameSystemId: 'sol' });
    zoomToDeep();
    fireEvent.click(screen.getByRole('button', { name: 'Inspect Aster I' }));
    expect(selection.select).toHaveBeenCalledWith(bodySelection('sol', 'sol-a1'));
    expect(props.onEditModeNodeTap).not.toHaveBeenCalled();
  });

  it('tapping a body away from a hub selects its system instead', () => {
    const selection = selectionControlFixture();
    renderStage({ detail: DETAIL, selection });
    zoomToDeep();
    fireEvent.click(screen.getByRole('button', { name: 'Inspect Aster I' }));
    expect(selection.select).toHaveBeenCalledWith(systemSelection('sol'));
  });

  it('tapping the Spaceport selects its system', () => {
    const selection = selectionControlFixture();
    renderStage({ detail: DETAIL, selection });
    zoomToDeep();
    fireEvent.click(screen.getByRole('button', { name: 'Inspect SOL Spaceport' }));
    expect(selection.select).toHaveBeenCalledWith(systemSelection('sol'));
  });

  it('tapping empty space clears the selection', () => {
    const selection = selectionControlFixture(systemSelection('aaa'));
    renderStage({ detail: DETAIL, selection });
    fireEvent.pointerUp(screen.getByTestId('star-map-viewport'));
    expect(selection.clear).toHaveBeenCalledTimes(1);
  });

  it('lights the picked body’s ring and dims the rest', () => {
    renderStage({
      detail: DETAIL,
      selection: selectionControlFixture(bodySelection('sol', 'sol-a1')),
    });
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
