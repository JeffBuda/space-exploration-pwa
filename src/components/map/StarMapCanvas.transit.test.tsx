import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { lyToCanvasPx } from '@/engine/constants';
import type { ActiveTransitVisual, RouteEdge, StarNode } from '@/engine/mapTypes';
import { StarMapCanvas } from './StarMapCanvas';

const node = (id: string, x: number): StarNode => ({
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
});

const NODES = { sol: node('sol', 0), far: node('far', 40) };
const EDGES: RouteEdge[] = [
  { id: 'sol-far', sourceId: 'sol', targetId: 'far', distanceLY: 40, hasPirates: false },
];
const FAR_PX = lyToCanvasPx(40);

/** ResizeObserver that reports a 400x500 canvas as soon as it observes. */
function stubMeasuredCanvas() {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private readonly cb: ResizeObserverCallback) {}
      observe() {
        this.cb(
          [{ contentRect: { width: 400, height: 500 } } as ResizeObserverEntry],
          this as unknown as ResizeObserver
        );
      }
      unobserve() {}
      disconnect() {}
    }
  );
}

/** Screen-space x of the ship's canvas-space x, read from the map's root transform. */
function shipScreenX(canvasX: number): number {
  const group = screen.getByTestId('star-map-canvas').querySelector('svg > g');
  const match = /translate\(([^,)]+), ([^,)]+)\) scale\(([^,)]+)\)/.exec(
    group?.getAttribute('transform') ?? ''
  );
  if (!match) throw new Error('map transform not found');
  return Number(match[1]) + canvasX * Number(match[3]);
}

function renderCanvas(activeTransit: ActiveTransitVisual | null) {
  render(
    <StarMapCanvas
      nodes={NODES}
      edges={EDGES}
      currentLocationId="sol"
      activeRoute={['far']}
      mode="edit_route"
      inspectedNodeId={null}
      activeTransit={activeTransit}
      onModeChange={() => {}}
      onEditModeNodeTap={() => {}}
      onInfoModeNodeTap={() => {}}
    />
  );
}

describe('StarMapCanvas transit framing', () => {
  beforeEach(stubMeasuredCanvas);
  afterEach(() => vi.unstubAllGlobals());

  const transit: ActiveTransitVisual = { fromNodeId: 'sol', toNodeId: 'far', progressRatio: 0.8 };

  it('opens centred on the interpolated ship position while in transit', () => {
    renderCanvas(transit);
    expect(shipScreenX(FAR_PX * 0.8)).toBeCloseTo(200, 0);
  });

  it('opens on the whole-cluster fit when the ship is parked', () => {
    renderCanvas(null);
    expect(shipScreenX(FAR_PX * 0.5)).toBeCloseTo(200, 0);
    expect(shipScreenX(0)).not.toBeCloseTo(200, 0);
  });

  it('Re-center Ship returns to the moving ship after panning away', () => {
    renderCanvas(transit);
    const canvas = screen.getByTestId('star-map-canvas');
    fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 140, clientY: 100 });
    fireEvent.pointerUp(canvas, { pointerId: 1 });
    expect(shipScreenX(FAR_PX * 0.8)).not.toBeCloseTo(200, 0);

    fireEvent.click(screen.getByRole('button', { name: /Re-center Ship/ }));
    expect(shipScreenX(FAR_PX * 0.8)).toBeCloseTo(200, 0);
  });

  it('Re-center Ship targets the origin star when parked (limited by the pan bounds)', () => {
    renderCanvas(null);
    const fitX = shipScreenX(0);
    fireEvent.click(screen.getByRole('button', { name: /Re-center Ship/ }));
    expect(shipScreenX(0)).toBeGreaterThan(fitX);
    expect(shipScreenX(FAR_PX * 0.8)).not.toBeCloseTo(200, 0);
  });
});
