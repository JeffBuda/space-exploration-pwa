import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { RouteEdge } from './RouteEdge';
import { RouteEdgeLayer } from './RouteEdgeLayer';
import type { RouteEdge as Edge, StarNode } from '@/engine/mapTypes';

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
  { id: 'a--b', sourceId: 'a', targetId: 'b', distanceLY: 4, hasPirates: true },
  { id: 'b--c', sourceId: 'b', targetId: 'c', distanceLY: 4, hasPirates: true },
];

const line = (id: string) => screen.getByTestId(id).querySelector('line');
const laneTitle = (id: string) =>
  screen.getByTestId(id).querySelector('title')?.textContent ?? null;

describe('RouteEdge', () => {
  it('draws a known-pirated lane red and names it', () => {
    render(
      <svg>
        <RouteEdge
          edge={EDGES[0]}
          nodes={NODES}
          isActive={false}
          isPirated
          hopNumber={0}
          showLabels={false}
        />
      </svg>
    );
    expect(laneTitle('route-edge-a-b')).toBe('Pirated lane');
    expect(line('route-edge-a-b')?.getAttribute('stroke')).toBe('hsl(var(--destructive))');
    expect(screen.getByTestId('route-edge-a-b')).toHaveAttribute('data-pirated', 'true');
  });

  it('draws every other lane plain, even when it is secretly pirated', () => {
    render(
      <svg>
        <RouteEdge
          edge={EDGES[0]}
          nodes={NODES}
          isActive={false}
          hopNumber={0}
          showLabels={false}
        />
      </svg>
    );
    expect(laneTitle('route-edge-a-b')).toBeNull();
    expect(line('route-edge-a-b')?.getAttribute('stroke')).toBe('hsl(var(--border))');
  });
});

describe('RouteEdge distance label', () => {
  const labelFor = (isPirated: boolean) => {
    render(
      <svg>
        <RouteEdge
          edge={EDGES[0]}
          nodes={NODES}
          isActive={false}
          isPirated={isPirated}
          hopNumber={0}
          showLabels
        />
      </svg>
    );
    return screen.getByText(/LY$/);
  };

  it('reads "4 LY" at a legible size on a plain lane', () => {
    const label = labelFor(false);
    expect(label).toHaveTextContent(/^4 LY$/);
    expect(Number(label.getAttribute('font-size'))).toBeGreaterThanOrEqual(13.4);
  });

  it('prefixes a skull on a known-pirated lane', () => {
    expect(labelFor(true)).toHaveTextContent('☠ 4 LY');
  });
});

describe('RouteEdge in the Risk lens', () => {
  it('prints the prior on an unknown lane and a tick on a clear one, with no seeded truth', () => {
    const { rerender } = render(
      <svg>
        <RouteEdge
          edge={EDGES[0]}
          nodes={NODES}
          isActive={false}
          hopNumber={0}
          showLabels
          lens="risk"
          intel={{ kind: 'unknown', prior: '≈ 1 in 8' }}
        />
      </svg>
    );
    expect(screen.getByText('≈ 1 in 8 ☠')).toBeInTheDocument();
    rerender(
      <svg>
        <RouteEdge
          edge={EDGES[0]}
          nodes={NODES}
          isActive={false}
          hopNumber={0}
          showLabels
          lens="risk"
          intel={{ kind: 'clear', prior: '≈ 1 in 8' }}
        />
      </svg>
    );
    expect(screen.getByText('✓ 4 LY')).toBeInTheDocument();
    expect(line('route-edge-a-b')?.getAttribute('stroke')).toBe('hsl(var(--color-success))');
  });
});

describe('RouteEdgeLayer', () => {
  it('marks only the lanes in piratedEdgeIds', () => {
    render(
      <svg>
        <RouteEdgeLayer
          edges={EDGES}
          nodes={NODES}
          piratedEdgeIds={['b--c']}
          currentLocationId="a"
          activeRoute={[]}
          showLabels={false}
        />
      </svg>
    );
    expect(laneTitle('route-edge-b-c')).toBe('Pirated lane');
    expect(laneTitle('route-edge-a-b')).toBeNull();
    expect(screen.getByTestId('route-edge-b-c')).toHaveAttribute('data-pirated', 'true');
    expect(screen.getByTestId('route-edge-a-b')).not.toHaveAttribute('data-pirated');
  });
});
