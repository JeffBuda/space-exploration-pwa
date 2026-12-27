import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ActionButton } from '@/components/elements/ActionButton';
import type { ActiveTransitVisual, RouteEdge, RouteSummary, StarNode } from '@/engine/mapTypes';
import type { RouteSheetView } from '@/lib/routeSheetView';
import { deepFreeze } from '@/test/deepFreeze';
import { useMapSelection } from '@/hooks/useMapSelection';
import type { MapSelection } from '@/lib/mapSelection';
import type { SelectionDescriber } from '@/lib/selectionSheetView';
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

const TRANSIT: ActiveTransitVisual = { fromNodeId: 'sol', toNodeId: 'aaa', progressRatio: 0.5 };
const READOUT: TransitReadoutView = {
  toName: 'Aaa',
  energyCost: 5,
  arrivesIn: '2:57',
  arrivalClock: '7:42 PM',
};

const BODY_NAMES: Record<string, string> = { 'sol-a1': 'Aster I' };

/** A stand-in for the shell's describer: a title, and Chart course on the stage's own handler. */
function describerFor(onChart: (nodeId: string) => void): SelectionDescriber {
  return (selection, { preview }) => {
    const title =
      selection.kind === 'body'
        ? (BODY_NAMES[selection.bodyId] ?? selection.bodyId)
        : (NODES[selection.systemId]?.name ?? selection.systemId);
    return {
      id: `${selection.kind}:${selection.systemId}`,
      title,
      subtitle: 'Star system · Discovered',
      badges: [],
      ...(preview
        ? {}
        : {
            action: {
              label: 'Chart course',
              onPress: () => {
                onChart(selection.systemId);
              },
            },
          }),
      details: { kind: 'system', facts: [{ label: 'Bodies', value: '2' }], badges: [] },
    };
  };
}

type StageProps = Omit<MapStageProps, 'selection'> & { initial?: MapSelection | null };

function Stage({ initial = null, ...props }: StageProps) {
  const selection = useMapSelection('STAR_SYSTEM_HUB', initial);
  return <MapStage {...props} selection={selection} />;
}

function renderStage(overrides: Partial<StageProps> = {}) {
  const onEditModeNodeTap = vi.fn();
  const props: StageProps = {
    nodes: NODES,
    edges: EDGES,
    currentLocationId: 'sol',
    routeAnchorId: 'sol',
    activeRoute: ['aaa'],
    onEditModeNodeTap,
    describeSelection: describerFor(onEditModeNodeTap),
    ...overrides,
  };
  render(<Stage {...props}>{overrides.children}</Stage>);
  return props;
}

const sheetOf = (title: string) => screen.queryByRole('region', { name: `${title} details` });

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

describe('MapStage tap selects, a button commits', () => {
  it('opens the sheet on a star tap and charts nothing', async () => {
    const props = renderStage({ activeRoute: [] });
    await userEvent.click(screen.getByLabelText('AAA'));
    expect(sheetOf('AAA')).toBeInTheDocument();
    expect(props.onEditModeNodeTap).not.toHaveBeenCalled();
  });

  it('has no Edit or View switch on a phone', () => {
    renderStage();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'View' })).not.toBeInTheDocument();
  });

  it('commits from the sheet’s button, which closes the sheet', async () => {
    const props = renderStage({ activeRoute: [] });
    await userEvent.click(screen.getByLabelText('AAA'));
    await userEvent.click(screen.getByRole('button', { name: 'Chart course' }));
    expect(props.onEditModeNodeTap).toHaveBeenCalledWith('aaa');
    expect(sheetOf('AAA')).not.toBeInTheDocument();
  });

  it('replaces the pick when another star is tapped', async () => {
    renderStage();
    await userEvent.click(screen.getByLabelText('AAA'));
    await userEvent.click(screen.getByLabelText('BBB'));
    expect(sheetOf('BBB')).toBeInTheDocument();
    expect(sheetOf('AAA')).not.toBeInTheDocument();
  });

  it('closes from its Close button, and on a tap on empty space', async () => {
    renderStage();
    await userEvent.click(screen.getByLabelText('BBB'));
    await userEvent.click(screen.getByRole('button', { name: 'Close BBB' }));
    expect(sheetOf('BBB')).not.toBeInTheDocument();
    await userEvent.click(screen.getByLabelText('BBB'));
    fireEvent.pointerUp(screen.getByTestId('star-map-viewport'));
    expect(sheetOf('BBB')).not.toBeInTheDocument();
  });

  it('rings the picked star and keeps the planned route on the map', async () => {
    const props = renderStage({ routeSheet: ROUTE_SHEET, summary: SUMMARY, onClearRoute: vi.fn() });
    await userEvent.click(screen.getByLabelText('BBB'));
    expect(screen.getByRole('button', { name: /Route to AAA/ })).toBeInTheDocument();
    expect(props.onClearRoute).not.toHaveBeenCalled();
  });

  it('sits inside the map column, left of the rail', async () => {
    renderStage();
    await userEvent.click(screen.getByLabelText('BBB'));
    const sheet = sheetOf('BBB');
    expect(screen.getByTestId('star-map-viewport').parentElement).toContainElement(sheet);
    expect(screen.getByTestId('map-side-rail')).not.toContainElement(sheet);
    expect(sheet).toHaveAttribute('data-placement', 'bottom');
  });
});

describe('MapStage taps on the ship’s own system', () => {
  it('frames the system’s orbits and selects it, without charting', async () => {
    const props = renderStage({ frameSystemId: 'sol' });
    await userEvent.click(screen.getByLabelText('SOL (Current Location)'));
    expect(screen.getByTestId('star-map-canvas')).toHaveAttribute('data-zoom-tier', 'deep');
    expect(sheetOf('SOL')).toBeInTheDocument();
    expect(props.onEditModeNodeTap).not.toHaveBeenCalled();
  });

  it('opens already framed on the ship’s system at the deep tier', () => {
    renderStage({ frameSystemId: 'sol' });
    expect(screen.getByTestId('star-map-canvas')).toHaveAttribute('data-zoom-tier', 'deep');
  });

  it('only selects it when nothing frames it (underway), charting nothing', async () => {
    const props = renderStage();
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
  it('makes the map inert, leaving the phase sheet live', () => {
    renderStage({ locked: true, children: <ActionButton type="button">Take Off</ActionButton> });
    expect(screen.getByTestId('star-map-canvas').closest('[inert]')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Take Off' }).closest('[inert]')).toBeNull();
  });

  it('draws no selection sheet while the map is inert', () => {
    renderStage({ locked: true, initial: { kind: 'system', systemId: 'bbb' } });
    expect(sheetOf('BBB')).not.toBeInTheDocument();
  });

  it('leaves the map live, and the sheet in reach, when not locked', () => {
    renderStage({ initial: { kind: 'system', systemId: 'bbb' } });
    expect(screen.getByTestId('star-map-canvas').closest('[inert]')).toBeNull();
    expect(sheetOf('BBB')).toBeInTheDocument();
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

  it('charts on a click and pins the star as a card, with no bottom sheet', async () => {
    const props = renderStage({ activeRoute: [] });
    await userEvent.click(screen.getByLabelText('AAA'));
    expect(props.onEditModeNodeTap).toHaveBeenCalledWith('aaa');
    const inspector = screen.getByTestId('map-inspector');
    expect(inspector).toHaveTextContent('AAA');
    expect(inspector).not.toHaveAttribute('data-preview');
    expect(sheetOf('AAA')).toHaveAttribute('data-placement', 'card');
    expect(screen.getAllByTestId('selection-sheet')).toHaveLength(1);
  });

  it('frames the ship’s own system on a click and pins it, without charting', async () => {
    const props = renderStage({ frameSystemId: 'sol' });
    await userEvent.click(screen.getByLabelText('SOL (Current Location)'));
    expect(props.onEditModeNodeTap).not.toHaveBeenCalled();
    expect(screen.getByTestId('map-inspector')).toHaveTextContent('SOL');
  });

  it('clears the pinned card on a tap on empty space', () => {
    renderStage({ initial: { kind: 'system', systemId: 'bbb' } });
    expect(screen.getByTestId('map-inspector')).toBeInTheDocument();
    fireEvent.pointerUp(screen.getByTestId('star-map-viewport'));
    expect(screen.queryByTestId('map-inspector')).not.toBeInTheDocument();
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
  it('draws no ship status card: the Help pill holds the badge key', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    );
    renderStage({ shipStatus: STATUS });
    expect(screen.queryByTestId('ship-status')).not.toBeInTheDocument();
    expect(screen.queryByTestId('map-badge-key')).not.toBeInTheDocument();
  });

  it('still draws the warp readout the map carries', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    );
    renderStage({ shipStatus: STATUS, activeTransit: TRANSIT, transitReadout: READOUT });
    expect(screen.getByTestId('transit-info')).toBeInTheDocument();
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
    expect(screen.getByTestId('ship-focus-button')).toBeInTheDocument();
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

  it('tapping a body of the ship’s own system selects it and edits no route', () => {
    const props = renderStage({ detail: DETAIL, frameSystemId: 'sol' });
    zoomToDeep();
    fireEvent.click(screen.getByRole('button', { name: 'Inspect Aster I' }));
    expect(sheetOf('Aster I')).toBeInTheDocument();
    expect(props.onEditModeNodeTap).not.toHaveBeenCalled();
  });

  it('tapping a body outside a hub selects its system instead', () => {
    renderStage({ detail: DETAIL });
    zoomToDeep();
    fireEvent.click(screen.getByRole('button', { name: 'Inspect Aster I' }));
    expect(sheetOf('SOL')).toBeInTheDocument();
    expect(sheetOf('Aster I')).not.toBeInTheDocument();
  });

  it('tapping the Spaceport selects the system', () => {
    renderStage({ detail: DETAIL });
    zoomToDeep();
    fireEvent.click(screen.getByRole('button', { name: 'Inspect SOL Spaceport' }));
    expect(sheetOf('SOL')).toBeInTheDocument();
  });

  it('tapping empty space clears the pick', () => {
    renderStage({ detail: DETAIL, initial: { kind: 'system', systemId: 'aaa' } });
    expect(sheetOf('AAA')).toBeInTheDocument();
    fireEvent.pointerUp(screen.getByTestId('star-map-viewport'));
    expect(sheetOf('AAA')).not.toBeInTheDocument();
  });

  it('lights the picked body’s ring and dims the rest', () => {
    renderStage({ detail: DETAIL, selectedBodyId: 'sol-a1' });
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
