import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { RouteEdge, StarNode } from '@/engine/mapTypes';
import { MAP_READOUT_MAX_ELEMENTS, type StarMapDetail } from '@/lib/mapDetail';
import { stubPointerEvents } from '@/test/mapDom';
import { bodyDetail, richSystem, starMapDetail, systemDetail } from '@/test/mapDetailFixture';
import { StarMapCanvas } from './StarMapCanvas';

const node = (id: string, x: number, extra: Partial<StarNode> = {}): StarNode => ({
  id,
  name: id.toUpperCase(),
  x,
  y: 0,
  isDiscovered: true,
  hasSpaceport: false,
  isFrontier: false,
  safety: 'Safe',
  bodyCount: 3,
  resourceHints: [],
  ...extra,
});

const NODES = {
  sol: node('sol', 0, { hasSpaceport: true }),
  near: node('near', 6),
  fog: node('fog', 12, { isFrontier: true }),
};
const lane = (a: string, b: string, distanceLY: number): RouteEdge => ({
  id: `${a}-${b}`,
  sourceId: a,
  targetId: b,
  distanceLY,
  hasPirates: false,
});
const EDGES = [lane('sol', 'near', 6.24), lane('near', 'fog', 6.3)];
const IOS = { width: 390, height: 844 };

function stubMeasuredCanvas({ width, height }: typeof IOS) {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private readonly cb: ResizeObserverCallback) {}
      observe() {
        this.cb([{ contentRect: { width, height } } as ResizeObserverEntry], this);
      }
      unobserve() {}
      disconnect() {}
    }
  );
}

function renderMap(detail?: StarMapDetail, piratedEdgeIds: string[] = []) {
  render(
    <StarMapCanvas
      nodes={NODES}
      edges={EDGES}
      detail={detail}
      piratedEdgeIds={piratedEdgeIds}
      currentLocationId="sol"
      routeAnchorId="sol"
      activeRoute={[]}
      mode="edit_route"
      inspectedNodeId={null}
      onModeChange={() => {}}
      onEditModeNodeTap={() => {}}
      onInfoModeNodeTap={() => {}}
    />
  );
}

const zoomIn = (times: number) => {
  for (let i = 0; i < times; i++) fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
};
const zoomOut = (times: number) => {
  for (let i = 0; i < times; i++) fireEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
};
const tier = () => screen.getByTestId('star-map-canvas').getAttribute('data-zoom-tier');
/** Zoom until the canvas reports `target`; each step is 1.25x so this lands inside the tier. */
function zoomToTier(target: string) {
  for (let i = 0; i < 40 && tier() !== target; i++) {
    if (target === 'sector') zoomOut(1);
    else zoomIn(1);
  }
  expect(tier()).toBe(target);
}

/** A seed whose planets sit clear of the port stock block under the star at the deep tier. */
const SCANNED = {
  ...starMapDetail([richSystem('sol'), systemDetail('near', [bodyDetail({ id: 'n1' })])]),
  originalSeed: 'roomy-seed-5',
};

beforeEach(() => {
  stubMeasuredCanvas(IOS);
  stubPointerEvents();
});
afterEach(() => vi.unstubAllGlobals());

describe('Star Map zoom tiers', () => {
  it('shows the seeded backdrop and compass only in the sector and nav tiers', () => {
    renderMap(SCANNED);
    zoomToTier('sector');
    expect(screen.getByTestId('compass-wheel')).toBeInTheDocument();
    zoomToTier('nav');
    expect(screen.getByTestId('sector-backdrop')).toBeInTheDocument();
    zoomToTier('system');
    expect(screen.getByTestId('sector-backdrop')).toBeInTheDocument();
    zoomToTier('deep');
    expect(screen.queryByTestId('sector-backdrop')).toBeNull();
  });

  it('draws whole-number lane distances far out and one decimal closer in', () => {
    renderMap(SCANNED);
    zoomToTier('sector');
    expect(
      screen.getAllByTestId('lane-distance').every((l) => /^\d+ LY$/.test(l.textContent))
    ).toBe(true);
    zoomToTier('nav');
    for (const pill of screen.getAllByTestId('lane-distance')) {
      expect(pill.textContent).toMatch(/^\d+\.\d LY$/);
    }
  });

  it('keeps stars as single dots until the system tier, then expands scanned systems only', () => {
    renderMap(SCANNED);
    zoomToTier('nav');
    expect(screen.queryByTestId('system-expansion-layer')).toBeNull();
    zoomToTier('system');
    expect(screen.getByTestId('system-expansion-sol')).toBeInTheDocument();
    expect(screen.queryByTestId('system-expansion-fog')).toBeNull();
    expect(screen.getByTestId('map-body-sol-a')).toHaveAttribute('data-moon', 'false');
    expect(screen.getByTestId('map-body-sol-a1')).toHaveAttribute('data-moon', 'true');
  });

  it('never expands a system without scan detail, at any zoom', () => {
    renderMap(starMapDetail([]));
    zoomToTier('deep');
    for (const id of ['sol', 'near', 'fog']) {
      expect(screen.queryByTestId(`system-expansion-${id}`)).toBeNull();
    }
  });

  it('writes no body text before the deep tier', () => {
    renderMap(SCANNED);
    zoomToTier('system');
    expect(screen.queryByTestId('body-readout-sol-a')).toBeNull();
    expect(screen.queryByTestId('port-readout-sol')).toBeNull();
  });
});

describe('Star Map deep tier', () => {
  beforeEach(() => {
    renderMap(SCANNED);
    zoomToTier('deep');
    fireEvent.click(screen.getByRole('button', { name: /Re-center Ship/ }));
  });

  it('names a body with its discovered, held and undiscovered elements marked apart', () => {
    const readout = screen.getByTestId('body-readout-sol-a');
    expect(within(readout).getByText('Aster')).toBeInTheDocument();
    expect(readout.querySelector('[data-knowledge="held"]')).toHaveTextContent('●Fe');
    expect(readout.querySelector('[data-knowledge="discovered"]')).toHaveTextContent('✓Au');
    expect(readout.querySelector('[data-knowledge="undiscovered"]')).toHaveTextContent('?Xe');
  });

  it('lists the focus port stock with bids and an ellipsis when more exists', () => {
    const readout = screen.getByTestId('port-readout-sol');
    expect(within(readout).getByText('PORT STOCK')).toBeInTheDocument();
    expect(readout).toHaveTextContent('●Fe 14');
    expect(readout).toHaveTextContent('✓Au 90');
    expect(readout).toHaveTextContent('…');
  });

  it('never lists more elements on a body than the readout cap', () => {
    for (const readout of screen.queryAllByTestId(/^body-readout-/)) {
      expect(readout.querySelectorAll('[data-knowledge]').length).toBeLessThanOrEqual(
        MAP_READOUT_MAX_ELEMENTS
      );
    }
  });

  it('draws no two text blocks over each other', () => {
    const blocks = screen.getAllByTestId(/-readout-/);
    expect(blocks.length).toBeGreaterThan(0);
    const ids = blocks.map((b) => b.getAttribute('data-testid'));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('keeps every star hit target at 44x44 even with systems expanded', () => {
    for (const name of ['SOL', 'NEAR', 'FOG']) {
      const hit = screen
        .getByRole('button', { name: new RegExp(`^${name}`) })
        .querySelector('rect');
      expect(Number(hit?.getAttribute('width'))).toBeGreaterThanOrEqual(44);
    }
  });

  it('draws text and strokes at a fixed screen size however deep the zoom', () => {
    const size = () => screen.getByTestId('body-readout-sol-a').getAttribute('font-size');
    const before = size();
    zoomIn(2);
    expect(tier()).toBe('deep');
    expect(size()).toBe(before);
  });
});

describe('Star Map cues', () => {
  it('fades a scanned system with nothing to mine, and marks unscanned systems as needing a scan', () => {
    const barren = starMapDetail([
      richSystem('sol'),
      systemDetail('near', [bodyDetail({ id: 'n1' })], { hasMineable: false }),
    ]);
    renderMap(barren);
    expect(screen.getByRole('button', { name: /^NEAR/ }).classList.contains('opacity-40')).toBe(
      true
    );
    expect(screen.getByRole('button', { name: /^SOL/ }).classList.contains('opacity-40')).toBe(
      false
    );
    const ring = (name: string) =>
      screen.getByRole('button', { name }).querySelectorAll('circle[stroke-dasharray="3 2"]');
    expect(ring('FOG')).toHaveLength(1);
    expect(ring('NEAR')).toHaveLength(0);
  });

  it('marks a port system with the spaceport diamond and a plain star without one', () => {
    renderMap(SCANNED);
    expect(
      screen
        .getByRole('button', { name: /^SOL/ })
        .querySelectorAll('[data-testid="spaceport-mark"]')
    ).toHaveLength(1);
    expect(
      screen
        .getByRole('button', { name: /^NEAR/ })
        .querySelectorAll('[data-testid="spaceport-mark"]')
    ).toHaveLength(0);
  });

  it('draws a contract lane that is also pirated with both channels', () => {
    renderMap(starMapDetail([richSystem('sol')], ['sol-near']), ['sol-near']);
    zoomToTier('nav');
    const edge = screen.getByTestId('route-edge-sol-near');
    expect(edge).toHaveAttribute('data-contract', 'true');
    expect(edge).toHaveAttribute('data-pirated', 'true');
    expect(within(edge).getByTestId('lane-contract-halo')).toBeInTheDocument();
    expect(within(edge).getByTestId('lane-hazard')).toBeInTheDocument();
    expect(within(edge).getByTestId('lane-distance')).toHaveTextContent(/^6\.2 LY$/);
  });

  it('renders the plain map without detail', () => {
    renderMap(undefined);
    zoomToTier('deep');
    expect(screen.queryByTestId('sector-backdrop')).toBeNull();
    expect(screen.queryByTestId('system-expansion-layer')).toBeNull();
  });
});

describe.each(['sector', 'nav', 'system', 'deep'] as const)(
  'Star Map cues at the %s tier',
  (target) => {
    beforeEach(() => {
      renderMap(
        starMapDetail(
          [
            richSystem('sol'),
            systemDetail('near', [bodyDetail({ id: 'n1' })], { hasMineable: false }),
          ],
          ['sol-near']
        ),
        ['sol-near']
      );
      zoomToTier(target);
      fireEvent.click(screen.getByRole('button', { name: /Re-center Ship/ }));
    });

    it('keeps the spaceport diamond, the needs-scan ring and the barren fade', () => {
      expect(
        screen
          .getByRole('button', { name: /^SOL/ })
          .querySelectorAll('[data-testid="spaceport-mark"]')
      ).toHaveLength(1);
      expect(
        screen
          .getByRole('button', { name: /^FOG/ })
          .querySelectorAll('circle[stroke-dasharray="3 2"]')
      ).toHaveLength(1);
      expect(screen.getByRole('button', { name: /^NEAR/ })).toHaveClass('opacity-40');
    });

    it('draws the contract lane with its halo and the pirate lane with its badge', () => {
      const edge = screen.getByTestId('route-edge-sol-near');
      expect(within(edge).getByTestId('lane-contract-halo')).toBeInTheDocument();
      expect(within(edge).getByTestId('lane-hazard')).toBeInTheDocument();
      expect(within(edge).getByTestId('lane-hazard-rail')).toBeInTheDocument();
    });

    it('writes lane distances the way the tier says', () => {
      const pill = within(screen.getByTestId('route-edge-sol-near')).getByTestId('lane-distance');
      expect(pill.textContent).toMatch(target === 'sector' ? /^\d+ LY$/ : /^\d+\.\d LY$/);
    });

    it('fades only non-essential star names, and only in the sector tier', () => {
      expect(screen.getByTestId('star-map-canvas')).toHaveAttribute(
        'data-low-zoom',
        String(target === 'sector')
      );
    });

    it('expands systems only from the system tier', () => {
      const expanded = screen.queryByTestId('system-expansion-sol') !== null;
      expect(expanded).toBe(target === 'system' || target === 'deep');
    });

    it('shows the backdrop graticule only before the deep tier', () => {
      expect(screen.queryByTestId('compass-wheel') !== null).toBe(target !== 'deep');
    });
  }
);

describe('Star Map nav tier route plan', () => {
  it('numbers the planned hops and keeps the ship beacon on its system', () => {
    render(
      <StarMapCanvas
        nodes={NODES}
        edges={EDGES}
        detail={SCANNED}
        currentLocationId="sol"
        routeAnchorId="sol"
        activeRoute={['near', 'fog']}
        mode="edit_route"
        inspectedNodeId={null}
        onModeChange={() => {}}
        onEditModeNodeTap={() => {}}
        onInfoModeNodeTap={() => {}}
      />
    );
    zoomToTier('nav');
    const badges = screen.getAllByText(/^[12]$/, { selector: 'text' });
    expect(badges.map((b) => b.textContent).sort()).toEqual(['1', '2']);
    expect(screen.getByTestId('ship-stationary-indicator')).toBeInTheDocument();
  });
});
