import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { GAME_CONSTANTS, lyToCanvasPx } from '@/engine/constants';
import { createProjection } from '@/lib/mapProjection';
import { scaleOf, translateOf } from '@/test/mapDom';
import type { ActiveTransitVisual, RouteEdge, StarNode } from '@/engine/mapTypes';
import { RouteEdgeLayer } from './RouteEdgeLayer';
import { StarNodeLayer } from './StarNodeLayer';
import { TransitMarker } from './TransitMarker';

const node = (id: string, x: number, y: number): StarNode => ({
  id,
  name: id.toUpperCase(),
  x,
  y,
  isDiscovered: true,
  hasSpaceport: false,
  isFrontier: false,
  safety: 'Safe',
  bodyCount: 1,
  resourceHints: [],
});

const NODES = { sol: node('sol', 0, 0), aaa: node('aaa', 10, 0), bbb: node('bbb', 10, 10) };
const EDGES: RouteEdge[] = [
  { id: 'sol-aaa', sourceId: 'sol', targetId: 'aaa', distanceLY: 10, hasPirates: false },
  { id: 'aaa-bbb', sourceId: 'aaa', targetId: 'bbb', distanceLY: 10, hasPirates: false },
];
const transit = (progressRatio: number, from = 'sol', to = 'aaa'): ActiveTransitVisual => ({
  fromNodeId: from,
  toNodeId: to,
  progressRatio,
});

const inSvg = (ui: React.ReactNode) => render(<svg>{ui}</svg>);
/** Canvas length of the 10 LY lane between sol and aaa, render spacing included. */
const LANE_PX = lyToCanvasPx(10);

describe('TransitMarker', () => {
  it.each([
    [0, '0%'],
    [0.5, '50%'],
    [0.8, '80%'],
    [1, '100%'],
  ])('sits %s of the way along the lane with a %s readout', (ratio, readout) => {
    inSvg(<TransitMarker transit={transit(ratio)} nodes={NODES} />);
    expect(screen.getByTestId('transit-ship-marker')).toHaveAttribute(
      'transform',
      `translate(${ratio * LANE_PX}, 0)`
    );
    expect(screen.getByTestId('transit-progress-readout')).toHaveTextContent(readout);
  });

  it('rotates the chevron onto the lane toward the destination', () => {
    inSvg(<TransitMarker transit={transit(0.5, 'aaa', 'bbb')} nodes={NODES} />);
    // aaa -> bbb runs straight down the screen (+y): 90 degrees.
    expect(screen.getByTestId('transit-ship-chevron')).toHaveAttribute('transform', 'rotate(90)');
    expect(screen.getByTestId('transit-ship-marker')).toHaveAttribute(
      'transform',
      `translate(${lyToCanvasPx(10)}, ${lyToCanvasPx(5)})`
    );
  });

  it('points backwards for a lane travelled against its stored direction', () => {
    inSvg(<TransitMarker transit={transit(0.5, 'aaa', 'sol')} nodes={NODES} />);
    expect(screen.getByTestId('transit-ship-chevron')).toHaveAttribute('transform', 'rotate(180)');
  });

  it('clamps out-of-range progress and renders nothing for unknown systems', () => {
    inSvg(<TransitMarker transit={transit(2)} nodes={NODES} />);
    expect(screen.getByTestId('transit-progress-readout')).toHaveTextContent('100%');
    inSvg(<TransitMarker transit={transit(0.5, 'sol', 'nowhere')} nodes={NODES} />);
    expect(screen.getAllByTestId('transit-ship-marker')).toHaveLength(1);
  });
});

describe('RouteEdgeLayer split progress edge', () => {
  const renderLayer = (activeTransit: ActiveTransitVisual | null) =>
    inSvg(
      <RouteEdgeLayer
        edges={EDGES}
        nodes={NODES}
        routeAnchorId="sol"
        activeRoute={['aaa']}
        activeTransit={activeTransit}
      />
    );

  it('splits only the flown lane at the ship: solid behind, flowing dashes ahead', () => {
    renderLayer(transit(0.5));
    const done = screen.getByTestId('transit-edge-completed');
    const left = screen.getByTestId('transit-edge-remaining');
    expect(done).toHaveAttribute('x2', String(0.5 * LANE_PX));
    expect(left).toHaveAttribute('x1', String(0.5 * LANE_PX));
    expect(left).toHaveAttribute('stroke-dasharray');
    expect(left).toHaveClass('animate-hyperlane-flow');
    expect(done).not.toHaveAttribute('stroke-dasharray');
    expect(screen.getAllByTestId('transit-edge-completed')).toHaveLength(1);
  });

  it('splits a lane stored in the opposite direction relative to the ship heading', () => {
    renderLayer(transit(0.25, 'aaa', 'sol'));
    expect(screen.getByTestId('transit-edge-completed')).toHaveAttribute('x1', String(LANE_PX));
    expect(screen.getByTestId('transit-edge-completed')).toHaveAttribute(
      'x2',
      String(0.75 * LANE_PX)
    );
  });

  it('hides the flown lane distance label so it cannot collide with the % readout', () => {
    inSvg(
      <RouteEdgeLayer
        edges={EDGES}
        nodes={NODES}
        routeAnchorId="sol"
        activeRoute={['aaa']}
        activeTransit={transit(0.5)}
      />
    );
    expect(screen.queryByText(/10\.0 LY/, { selector: 'text' })).toBeInTheDocument();
    expect(screen.getAllByText(/10\.0 LY/)).toHaveLength(1);
  });

  it('draws unsplit lanes when the ship is parked', () => {
    renderLayer(null);
    expect(screen.queryByTestId('transit-edge-completed')).not.toBeInTheDocument();
  });
});

describe('StarNodeLayer stationary vs moving ship', () => {
  const renderNodes = (activeTransit: ActiveTransitVisual | null) =>
    inSvg(
      <StarNodeLayer
        nodes={Object.values(NODES)}
        currentLocationId="sol"
        activeRoute={[]}
        inspectedNodeId={null}
        showLabels
        hitSlopSize={44}
        onNodeTap={() => {}}
        activeTransit={activeTransit}
      />
    );

  it('shows the pulsing docked indicator on the current system when parked', () => {
    renderNodes(null);
    expect(screen.getAllByTestId('ship-stationary-indicator')).toHaveLength(1);
    expect(screen.queryByTestId('departed-origin-ring')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'SOL (Current Location)' })).toBeInTheDocument();
  });

  it('swaps the pulse for a Departed origin ring while in transit', () => {
    renderNodes(transit(0.4));
    expect(screen.queryByTestId('ship-stationary-indicator')).not.toBeInTheDocument();
    expect(screen.getAllByTestId('departed-origin-ring')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'SOL (Departed)' })).toBeInTheDocument();
  });

  it('locks the destination of the leg in flight with its own ring and label', () => {
    renderNodes(transit(0.4));
    expect(screen.getAllByTestId('locked-destination-ring')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'AAA (Destination, locked)' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'BBB (Destination, locked)' })
    ).not.toBeInTheDocument();
  });

  it('shows no destination lock when parked', () => {
    renderNodes(null);
    expect(screen.queryByTestId('locked-destination-ring')).not.toBeInTheDocument();
  });
});

describe('TransitMarker projection', () => {
  it('follows the zoom-projected lane position with a clamped glyph scale', () => {
    const projection = createProjection({ x: 100, y: 50, scale: 3 });
    inSvg(<TransitMarker transit={transit(0.5)} nodes={NODES} projection={projection} />);
    // 0.5 along the lane = half its canvas length -> 100 + half * 3.
    const marker = screen.getByTestId('transit-ship-marker');
    expect(translateOf(marker)).toEqual({ x: 100 + 0.5 * LANE_PX * 3, y: 50 });
    expect(scaleOf(marker.querySelector('.map-glyph') as Element)).toBe(
      GAME_CONSTANTS.MAP_GLYPH_MAX_SCALE
    );
  });

  it('splits the lane line in screen space with a constant stroke weight', () => {
    const projection = createProjection({ x: 0, y: 0, scale: 0.25 });
    render(
      <svg>
        <RouteEdgeLayer
          edges={EDGES}
          nodes={NODES}
          routeAnchorId="sol"
          activeRoute={[]}
          activeTransit={transit(0.5)}
          projection={projection}
        />
      </svg>
    );
    const done = screen.getByTestId('transit-edge-completed');
    expect(done).toHaveAttribute('x2', String(0.5 * LANE_PX * 0.25));
    expect(done).toHaveAttribute('stroke-width', '3');
  });
});
