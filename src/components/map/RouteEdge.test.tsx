import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { RouteEdge } from './RouteEdge';
import { RouteEdgeLayer } from './RouteEdgeLayer';
import type { RouteEdge as Edge, StarNode } from '@/engine/mapTypes';
import { translateOf } from '@/test/mapDom';
import { lyToCanvasPx } from '@/engine/constants';

/** A lane this many canvas px long cannot hold its distance pill. */
const SHORT_LANE_PX = 96;

const star = (id: string, x: number): StarNode => ({
  id,
  name: id,
  x,
  y: 0,
  isDiscovered: true,
  hasSpaceport: false,
  isFrontier: false,
  safety: 'Safe',
  bodyCount: 1,
  resourceHints: [],
});

const NODES = { a: star('a', 0), b: star('b', 4), c: star('c', 8) };
const EDGES: Edge[] = [
  { id: 'a--b', sourceId: 'a', targetId: 'b', distanceLY: 4.2, hasPirates: true },
  { id: 'b--c', sourceId: 'b', targetId: 'c', distanceLY: 4, hasPirates: true },
];

const renderEdge = (props: Partial<Parameters<typeof RouteEdge>[0]> = {}) =>
  render(
    <svg>
      <RouteEdge edge={EDGES[0]} nodes={NODES} isActive={false} hopNumber={0} {...props} />
    </svg>
  );

const mainLine = (id: string) =>
  screen.getByTestId(id).querySelector(':scope > line:not([data-testid])');

describe('RouteEdge', () => {
  it('draws a known-pirated lane red, names it and marks it with a badge', () => {
    renderEdge({ isPirated: true });
    expect(screen.getByTestId('route-edge-a-b').querySelector('title')?.textContent).toBe(
      'Pirated lane'
    );
    expect(mainLine('route-edge-a-b')?.getAttribute('stroke')).toBe('hsl(var(--destructive))');
    expect(screen.getByTestId('route-edge-a-b')).toHaveAttribute('data-pirated', 'true');
    expect(screen.getByTestId('lane-hazard')).toHaveTextContent('⚠');
  });

  it('draws every other lane plain, even when it is secretly pirated', () => {
    renderEdge();
    expect(screen.getByTestId('route-edge-a-b').querySelector('title')).toBeNull();
    expect(screen.queryByTestId('lane-hazard')).toBeNull();
    expect(mainLine('route-edge-a-b')?.getAttribute('stroke')).toBe('hsl(var(--border))');
  });
});

describe('RouteEdge distance label', () => {
  it('reads whole light-years in the sector tier and one decimal in the nav tier', () => {
    const { unmount } = renderEdge({ isActive: true, hopNumber: 1, tier: 'sector' });
    expect(screen.getByTestId('lane-distance')).toHaveTextContent(/^4 LY$/);
    unmount();
    renderEdge({ isActive: true, hopNumber: 1, tier: 'nav' });
    const text = screen.getByTestId('lane-distance').querySelector('text');
    expect(text).toHaveTextContent(/^4\.2 LY$/);
    expect(Number(text?.getAttribute('font-size'))).toBeGreaterThanOrEqual(13.4);
  });

  it('drops the pill of a plain lane too short to hold it, but keeps a pirated one', () => {
    const shortNodes = { a: star('a', 0), b: star('b', SHORT_LANE_PX / lyToCanvasPx(1)) };
    const { unmount } = renderEdge({ nodes: shortNodes });
    expect(screen.queryByTestId('lane-distance')).toBeNull();
    unmount();
    renderEdge({ nodes: shortNodes, isPirated: true });
    expect(screen.getByTestId('lane-distance')).toHaveTextContent('4.2 LY');
  });
});

describe('RouteEdge contract and pirate dual coding', () => {
  it('shows the contract stroke, the pirate badge and a plain distance together', () => {
    renderEdge({ isContract: true, isPirated: true });
    const edge = screen.getByTestId('route-edge-a-b');
    expect(edge).toHaveAttribute('data-contract', 'true');
    expect(edge).toHaveAttribute('data-pirated', 'true');
    expect(mainLine('route-edge-a-b')?.getAttribute('stroke')).toBe('hsl(var(--accent))');
    expect(screen.getByTestId('lane-contract-halo')).toBeInTheDocument();
    expect(screen.getByTestId('lane-hazard-rail')).toBeInTheDocument();
    expect(screen.getByTestId('lane-hazard')).toBeInTheDocument();
    expect(screen.getByTestId('lane-distance')).toHaveTextContent(/^4\.2 LY$/);
  });

  it('puts the pirate badge and the distance pill on opposite sides of the lane', () => {
    renderEdge({ isContract: true, isPirated: true });
    const badge = translateOf(screen.getByTestId('lane-hazard'));
    const pill = translateOf(screen.getByTestId('lane-distance'));
    const laneY = 0;
    expect(Math.sign(badge.y - laneY)).toBe(-Math.sign(pill.y - laneY));
    expect(Math.abs(badge.y - pill.y)).toBeGreaterThan(20);
  });

  it('keeps the pirate hazard off the lane label and the contract halo off a plain lane', () => {
    renderEdge({ isPirated: true });
    expect(screen.getByTestId('lane-distance')).not.toHaveTextContent('⚠');
    expect(screen.queryByTestId('lane-contract-halo')).toBeNull();
    expect(screen.queryByTestId('lane-hazard-rail')).toBeNull();
  });
});

describe('RouteEdgeLayer', () => {
  it('marks only the lanes in piratedEdgeIds and contractEdgeIds', () => {
    render(
      <svg>
        <RouteEdgeLayer
          edges={EDGES}
          nodes={NODES}
          piratedEdgeIds={['b--c']}
          contractEdgeIds={['a--b']}
          routeAnchorId="a"
          activeRoute={[]}
        />
      </svg>
    );
    expect(screen.getByTestId('route-edge-b-c')).toHaveAttribute('data-pirated', 'true');
    expect(screen.getByTestId('route-edge-a-b')).not.toHaveAttribute('data-pirated');
    expect(screen.getByTestId('route-edge-a-b')).toHaveAttribute('data-contract', 'true');
    expect(screen.getByTestId('route-edge-b-c')).not.toHaveAttribute('data-contract');
  });
});

describe('contract route focus', () => {
  it('draws a picked-route lane bolder than a plain contract lane, in the contract colour', () => {
    const { unmount } = renderEdge({ isContract: true });
    const plain = Number(mainLine('route-edge-a-b')?.getAttribute('stroke-width'));
    unmount();
    renderEdge({ isContract: true, isFocus: true });
    const edge = screen.getByTestId('route-edge-a-b');
    expect(edge).toHaveAttribute('data-focus', 'true');
    expect(Number(mainLine('route-edge-a-b')?.getAttribute('stroke-width'))).toBeGreaterThan(plain);
    expect(mainLine('route-edge-a-b')).toHaveAttribute('stroke', 'hsl(var(--accent))');
    expect(Number(screen.getByTestId('lane-contract-halo').getAttribute('stroke-width'))).toBe(12);
  });

  it('the layer treats focus lanes as contract lanes and marks only them as focused', () => {
    render(
      <svg>
        <RouteEdgeLayer
          edges={EDGES}
          nodes={NODES}
          focusEdgeIds={['b--c']}
          routeAnchorId="a"
          activeRoute={[]}
        />
      </svg>
    );
    expect(screen.getByTestId('route-edge-b-c')).toHaveAttribute('data-focus', 'true');
    expect(screen.getByTestId('route-edge-b-c')).toHaveAttribute('data-contract', 'true');
    expect(screen.getByTestId('route-edge-a-b')).not.toHaveAttribute('data-focus');
    expect(screen.getByTestId('route-edge-a-b')).not.toHaveAttribute('data-contract');
  });
});
