import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { stubPointerEvents } from '@/test/mapDom';
import type { RouteEdge, StarNode } from '@/engine/mapTypes';
import { TransitMap } from './TransitMap';

const node = (id: string, x: number, over: Partial<StarNode> = {}): StarNode => ({
  id,
  name: id.toUpperCase(),
  x,
  y: 0,
  isDiscovered: true,
  hasSpaceport: false,
  isFrontier: false,
  safety: 'Safe',
  bodyCount: 1,
  resourceHints: [],
  ...over,
});

const NODES = {
  sol: node('sol', 0),
  far: node('far', 40, { hasSpaceport: true, safety: 'Unsafe' }),
};
const EDGES: RouteEdge[] = [
  { id: 'sol-far', sourceId: 'sol', targetId: 'far', distanceLY: 40, hasPirates: false },
];

function renderMap() {
  return render(
    <TransitMap
      nodes={NODES}
      edges={EDGES}
      currentLocationId="sol"
      routeAnchorId="far"
      activeRoute={[]}
      activeTransit={{ fromNodeId: 'sol', toNodeId: 'far', progressRatio: 0.5 }}
    />
  );
}

function stubMeasuredCanvas() {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private readonly cb: ResizeObserverCallback) {}
      observe() {
        this.cb([{ contentRect: { width: 400, height: 500 } } as ResizeObserverEntry], this);
      }
      unobserve() {}
      disconnect() {}
    }
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('TransitMap', () => {
  it('shows the star map without the Plan/Info switch (no route plotting mid-warp)', () => {
    stubMeasuredCanvas();
    stubPointerEvents();
    renderMap();
    expect(screen.getByTestId('star-map-canvas')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit Route' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'System Info' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Re-center Ship' })).toBeInTheDocument();
  });

  it('inspects a tapped system without changing the route', () => {
    stubMeasuredCanvas();
    stubPointerEvents();
    renderMap();
    expect(screen.queryByTestId('transit-inspected')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /FAR/ }));
    const strip = within(screen.getByTestId('transit-inspected'));
    expect(strip.getByText('FAR')).toBeInTheDocument();
    expect(strip.getByText('Unsafe')).toBeInTheDocument();
    expect(strip.getByText('Port')).toBeInTheDocument();
  });
});
