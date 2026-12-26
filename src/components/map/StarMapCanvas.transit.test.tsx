import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ActiveTransitVisual, RouteEdge, StarNode } from '@/engine/mapTypes';
import { stubPointerEvents, translateOf } from '@/test/mapDom';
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

/** ResizeObserver that reports a 400x500 canvas as soon as it observes. */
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

/** Screen x of the moving ship marker (in transit) or of a star (parked). */
const markerX = () => translateOf(screen.getByTestId('transit-ship-marker')).x;
const starX = (name: string) => translateOf(screen.getByRole('button', { name })).x;
const SOL = 'SOL (Current Location)';

function renderCanvas(activeTransit: ActiveTransitVisual | null) {
  render(
    <StarMapCanvas
      nodes={NODES}
      edges={EDGES}
      currentLocationId="sol"
      routeAnchorId="sol"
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
  beforeEach(() => {
    stubMeasuredCanvas();
    stubPointerEvents();
  });
  afterEach(() => vi.unstubAllGlobals());

  const transit: ActiveTransitVisual = { fromNodeId: 'sol', toNodeId: 'far', progressRatio: 0.8 };

  it('opens centred on the interpolated ship position while in transit', () => {
    renderCanvas(transit);
    expect(markerX()).toBeCloseTo(200, 0);
  });

  it('opens on the whole-cluster fit when the ship is parked', () => {
    renderCanvas(null);
    expect((starX(SOL) + starX('FAR')) / 2).toBeCloseTo(200, 0);
    expect(starX(SOL)).not.toBeCloseTo(200, 0);
  });

  it('Re-center Ship returns to the moving ship after panning away', () => {
    renderCanvas(transit);
    const canvas = screen.getByTestId('star-map-viewport');
    fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 140, clientY: 100 });
    fireEvent.pointerUp(canvas, { pointerId: 1 });
    expect(markerX()).not.toBeCloseTo(200, 0);

    fireEvent.click(screen.getByRole('button', { name: /Re-center Ship/ }));
    expect(markerX()).toBeCloseTo(200, 0);
  });

  it('never offers the system orbit mid-lane: it re-centres, then rests', () => {
    renderCanvas(transit);
    const button = screen.getByTestId('ship-focus-button');
    expect(button).toHaveAttribute('data-step', 'locked');
    const canvas = screen.getByTestId('star-map-viewport');
    fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 140, clientY: 100 });
    fireEvent.pointerUp(canvas, { pointerId: 1 });
    expect(button).toHaveAttribute('data-step', 'recenter');
    fireEvent.click(button);
    expect(button).toHaveAttribute('data-step', 'locked');
    expect(markerX()).toBeCloseTo(200, 0);
  });

  it('Re-center Ship targets the origin star when parked (limited by the pan bounds)', () => {
    renderCanvas(null);
    const fitX = starX(SOL);
    fireEvent.click(screen.getByRole('button', { name: /Re-center Ship/ }));
    expect(starX(SOL)).toBeGreaterThan(fitX);
  });
});
