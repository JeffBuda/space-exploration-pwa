import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import type { StarNode } from '@/engine/mapTypes';
import { useStarMapViewport, type StarMapViewportApi } from './useStarMapViewport';

const node = (id: string, x: number): StarNode => ({
  id,
  name: id.toUpperCase(),
  x,
  y: 0,
  isDiscovered: true,
  hasSpaceport: id === 'sol',
  isFrontier: false,
  safety: 'Safe',
  bodyCount: 1,
  resourceHints: [],
});

const TWO_NODES: Record<string, StarNode> = { sol: node('sol', 0), aaa: node('aaa', 3) };
const THREE_NODES: Record<string, StarNode> = { ...TWO_NODES, far: node('far', 30) };

let resizeCallback: ResizeObserverCallback | null = null;
let measured = { width: 300, height: 400 };

function fireResize(width: number, height: number) {
  measured = { width, height };
  resizeCallback?.([{ contentRect: measured } as ResizeObserverEntry], {} as ResizeObserver);
}

function Harness({
  nodes,
  apiRef,
}: {
  nodes: Record<string, StarNode>;
  apiRef: { current: StarMapViewportApi | null };
}) {
  const api = useStarMapViewport({ nodes, currentLocationId: 'sol' });
  apiRef.current = api;
  return <div ref={api.containerRef} data-testid="map-box" />;
}

describe('useStarMapViewport auto-fit', () => {
  beforeEach(() => {
    resizeCallback = null;
    measured = { width: 300, height: 400 };
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(cb: ResizeObserverCallback) {
          resizeCallback = cb;
        }
        observe() {
          resizeCallback?.([{ contentRect: measured } as ResizeObserverEntry], this);
        }
        unobserve() {}
        disconnect() {}
      }
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it('keeps the user zoom across resizes until the node count changes', () => {
    const apiRef: { current: StarMapViewportApi | null } = { current: null };
    const { rerender } = render(<Harness nodes={TWO_NODES} apiRef={apiRef} />);
    const fitScale = apiRef.current?.transform.scale ?? 0;
    expect(fitScale).toBeGreaterThan(1);

    // The player zooms in; a later resize (e.g. drawer slide) must not yank the view back to fit.
    act(() => apiRef.current?.zoomBy(-0.25));
    const userScale = apiRef.current?.transform.scale ?? 0;
    expect(userScale).toBeLessThan(fitScale);
    act(() => fireResize(400, 600));
    expect(apiRef.current?.transform.scale).toBeCloseTo(userScale);

    // A newly revealed system re-arms the auto-fit: the cluster is refit at the current size.
    rerender(<Harness nodes={THREE_NODES} apiRef={apiRef} />);
    expect(apiRef.current?.transform.scale).toBeLessThan(userScale);
  });
});
