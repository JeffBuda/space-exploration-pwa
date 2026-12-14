import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { GAME_CONSTANTS } from '@/engine/constants';
import type { RouteEdge, StarNode } from '@/engine/mapTypes';
import { scaleOf, stubPointerEvents, translateOf } from '@/test/mapDom';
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
  bodyCount: 1,
  resourceHints: [],
  ...extra,
});

const { PIXELS_PER_LY, FIT_VIEWPORT_PADDING_PX } = GAME_CONSTANTS;
/** Mirrors the hook's auto-fit label allowance (px) around the cluster. */
const FIT_LABEL_ALLOWANCE_X = 64;

/** A cluster whose width exactly fills the auto-fit area, so the map opens at 1.0x. */
function clusterFor(width: number) {
  const spanLY = (width - (FIT_VIEWPORT_PADDING_PX + FIT_LABEL_ALLOWANCE_X) * 2) / PIXELS_PER_LY;
  const nodes = {
    sol: node('sol', 0),
    near: node('near', 3),
    far: node('far', spanLY, { hasSpaceport: true }),
  };
  const edges: RouteEdge[] = [
    { id: 'sol-near', sourceId: 'sol', targetId: 'near', distanceLY: 3, hasPirates: false },
    { id: 'sol-far', sourceId: 'sol', targetId: 'far', distanceLY: 9, hasPirates: false },
  ];
  return { nodes, edges };
}

interface Viewport {
  width: number;
  height: number;
}
const IOS: Viewport = { width: 390, height: 844 };
const DESKTOP: Viewport = { width: 1280, height: 800 };

function stubMeasuredCanvas({ width, height }: Viewport) {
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

function renderMap(width: number) {
  const { nodes, edges } = clusterFor(width);
  render(
    <StarMapCanvas
      nodes={nodes}
      edges={edges}
      currentLocationId="sol"
      activeRoute={['far']}
      mode="edit_route"
      inspectedNodeId={null}
      onModeChange={() => {}}
      onEditModeNodeTap={() => {}}
      onInfoModeNodeTap={() => {}}
    />
  );
}

const zoomIn = () => fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
const zoomOut = () => fireEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
const canvas = () => screen.getByTestId('star-map-canvas');
const star = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}`) });
const starX = (name: string) => translateOf(star(name)).x;
const gap = () => starX('NEAR') - starX('SOL');
/** Exact zoom, derived from the projected spacing of two stars 3 LY apart. */
const zoomNow = () => gap() / (3 * PIXELS_PER_LY);

/** Zoom states: widest legal, below the declutter threshold, auto-fit 1.0x, and close-up. */
function goToZoom(target: number) {
  while (zoomNow() < target - 0.01) zoomIn();
  while (zoomNow() > target + 0.01) zoomOut();
}

describe.each([
  ['iOS portrait 390x844', IOS],
  ['desktop 1280x800', DESKTOP],
])('Star Map zoom projection (%s)', (_label, viewport) => {
  beforeEach(() => {
    stubMeasuredCanvas(viewport);
    stubPointerEvents();
    renderMap(viewport.width);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('adds spacing between dense nearby stars as you zoom in', () => {
    goToZoom(0.25);
    const wide = gap();
    goToZoom(1);
    const natural = gap();
    goToZoom(3);
    const close = gap();
    expect(natural / wide).toBeCloseTo(4, 1);
    expect(close / natural).toBeCloseTo(3, 1);
  });

  it('never puts a scale() on the scene: zoom does not inflate text or strokes', () => {
    for (const zoom of [0.25, 1, 3]) {
      goToZoom(zoom);
      expect(screen.getByTestId('star-map-scene')).not.toHaveAttribute('transform');
    }
  });

  it('keeps label font sizes fixed and the glyph scale inside the clamped band', () => {
    for (const zoom of [0.25, 1, 3]) {
      goToZoom(zoom);
      const name = screen.getByText('NEAR');
      expect(name).toHaveAttribute('font-size', '10');
      const glyph = name.closest('.map-glyph');
      expect(glyph).not.toBeNull();
      const g = scaleOf(glyph as Element) ?? NaN;
      expect(g).toBeGreaterThanOrEqual(GAME_CONSTANTS.MAP_GLYPH_MIN_SCALE);
      expect(g).toBeLessThanOrEqual(GAME_CONSTANTS.MAP_GLYPH_MAX_SCALE);
    }
    goToZoom(1);
    expect(scaleOf(screen.getByText('NEAR').closest('.map-glyph') as Element)).toBe(1);
  });

  it('keeps lane stroke weights constant at every zoom', () => {
    for (const zoom of [0.25, 1, 3]) {
      goToZoom(zoom);
      const lane = screen.getByTestId('route-edge-sol-near').querySelector('line');
      const active = screen.getByTestId('route-edge-sol-far').querySelector('line');
      expect(lane).toHaveAttribute('stroke-width', '1.5');
      expect(active).toHaveAttribute('stroke-width', '2.5');
    }
  });

  it('keeps every star hit target at >= 44x44 screen px at every zoom', () => {
    for (const zoom of [0.25, 1, 3]) {
      goToZoom(zoom);
      for (const name of ['SOL', 'NEAR', 'FAR']) {
        const hit = star(name).querySelector('rect');
        expect(Number(hit?.getAttribute('width'))).toBeGreaterThanOrEqual(44);
        expect(Number(hit?.getAttribute('height'))).toBeGreaterThanOrEqual(44);
      }
    }
  });

  it('flags low zoom and marks the essential labels the CSS fade must keep', () => {
    goToZoom(0.25);
    expect(canvas()).toHaveAttribute('data-low-zoom', 'true');
    const label = (text: string) => screen.getByText(text).closest('.star-map-label');
    // Current system and route stops stay readable; an off-route star's name may fade.
    expect(label('SOL')).toHaveAttribute('data-essential', 'true');
    expect(label('FAR')).toHaveAttribute('data-essential', 'true');
    expect(label('NEAR')).toHaveAttribute('data-essential', 'false');
    // Lane pills: the active route's stays, the idle lane's may fade. Tags stay in the DOM.
    const pills = screen.getAllByText(/LY · /).map((t) => t.closest('.star-map-label'));
    expect(pills.map((p) => p?.getAttribute('data-essential')).sort()).toEqual(['false', 'true']);
    expect(screen.getByText('[PORT]')).toBeInTheDocument();
    goToZoom(1);
    expect(canvas()).toHaveAttribute('data-low-zoom', 'false');
  });

  it('zoom buttons keep the centre of the visible map fixed', () => {
    const centerX = viewport.width / 2;
    const canvasUnder = (starScreenX: number, zoom: number) => (centerX - starScreenX) / zoom;
    const zoomBefore = zoomNow();
    const under = canvasUnder(starX('SOL'), zoomBefore);
    zoomIn();
    expect(starX('SOL') + under * zoomNow()).toBeCloseTo(centerX, 0);
  });

  it('wheel zoom is anchored on the cursor', () => {
    const cursor = { clientX: viewport.width * 0.7, clientY: 200 };
    const before = zoomNow();
    const under = (cursor.clientX - starX('SOL')) / before;
    fireEvent.wheel(canvas(), { deltaY: -100, ...cursor });
    expect(zoomNow()).toBeGreaterThan(before);
    expect(starX('SOL') + under * zoomNow()).toBeCloseTo(cursor.clientX, 0);
    fireEvent.wheel(canvas(), { deltaY: 100, ...cursor });
    expect(zoomNow()).toBeCloseTo(before, 1);
  });

  it('pinch doubles the zoom around the pinch midpoint', () => {
    expect(zoomNow()).toBeCloseTo(1, 1);
    const mid = 200; // midpoint of the two fingers once the pinch has spread
    const under = (mid - starX('SOL')) / zoomNow();
    const down = (id: number, x: number) =>
      fireEvent.pointerDown(canvas(), { pointerId: id, clientX: x, clientY: 200 });
    const move = (id: number, x: number) =>
      fireEvent.pointerMove(canvas(), { pointerId: id, clientX: x, clientY: 200 });
    down(1, 100);
    down(2, 200);
    move(2, 200); // baseline: 100px apart (no movement yet)
    move(2, 300); // 100 -> 200px apart, midpoint stays 200
    fireEvent.pointerUp(canvas(), { pointerId: 1 });
    fireEvent.pointerUp(canvas(), { pointerId: 2 });
    expect(zoomNow()).toBeCloseTo(2, 1);
    expect(starX('SOL') + under * zoomNow()).toBeCloseTo(mid, 0);
  });

  it('single-finger pan shifts every star together without changing spacing', () => {
    goToZoom(1);
    const spacing = gap();
    const solBefore = starX('SOL');
    fireEvent.pointerDown(canvas(), { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(canvas(), { pointerId: 1, clientX: 60, clientY: 100 });
    fireEvent.pointerUp(canvas(), { pointerId: 1 });
    expect(starX('SOL')).toBeCloseTo(solBefore - 40, 3);
    expect(gap()).toBeCloseTo(spacing, 3);
  });

  it('pan stops PAN_PADDING_PX past the outermost star when zoomed in', () => {
    goToZoom(3);
    fireEvent.pointerDown(canvas(), { pointerId: 1, clientX: 0, clientY: 100 });
    fireEvent.pointerMove(canvas(), { pointerId: 1, clientX: 9000, clientY: 100 });
    fireEvent.pointerUp(canvas(), { pointerId: 1 });
    expect(starX('SOL')).toBeCloseTo(GAME_CONSTANTS.PAN_PADDING_PX, 3);
  });

  it('zoom controls disable at the zoom limits', () => {
    goToZoom(GAME_CONSTANTS.MAX_MAP_ZOOM);
    expect(screen.getByRole('button', { name: 'Zoom in' })).toBeDisabled();
    for (let i = 0; i < 20; i++) zoomOut();
    expect(zoomNow()).toBeCloseTo(GAME_CONSTANTS.MIN_MAP_ZOOM, 1);
    expect(screen.getByRole('button', { name: 'Zoom out' })).toBeDisabled();
  });

  it('Re-center Ship still works after zooming in', () => {
    goToZoom(2);
    fireEvent.click(screen.getByRole('button', { name: /Re-center Ship/ }));
    expect(zoomNow()).toBeCloseTo(2, 1);
    // Sol is the outermost star, so the pan clamp can hold it short of dead centre.
    const target = Math.min(viewport.width / 2, GAME_CONSTANTS.PAN_PADDING_PX);
    expect(starX('SOL')).toBeCloseTo(target, 0);
  });
});

describe('auto-fit latch', () => {
  let resizeCallback: ResizeObserverCallback | null = null;
  let measured: Viewport = { width: 390, height: 844 };

  beforeEach(() => {
    resizeCallback = null;
    measured = { width: 390, height: 844 };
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
    stubPointerEvents();
  });
  afterEach(() => vi.unstubAllGlobals());

  function canvasElement(nodes: Record<string, StarNode>, edges: RouteEdge[]) {
    return (
      <StarMapCanvas
        nodes={nodes}
        edges={edges}
        currentLocationId="sol"
        activeRoute={['far']}
        mode="edit_route"
        inspectedNodeId={null}
        onModeChange={() => {}}
        onEditModeNodeTap={() => {}}
        onInfoModeNodeTap={() => {}}
      />
    );
  }

  it('keeps the user zoom across resizes until the node count grows', () => {
    const { nodes, edges } = clusterFor(390); // opens auto-fit at 1.0x
    const view = render(canvasElement(nodes, edges));
    expect(zoomNow()).toBeCloseTo(1, 1);

    zoomOut(); // the player takes over the view
    expect(zoomNow()).toBeCloseTo(0.75, 1);

    // A resize (drawer slide, rotation) must not yank the view back to fit.
    act(() => {
      resizeCallback?.(
        [{ contentRect: { width: 1280, height: 800 } } as ResizeObserverEntry],
        {} as ResizeObserver
      );
    });
    expect(zoomNow()).toBeCloseTo(0.75, 1);

    // A newly revealed system re-arms the auto-fit at the current size.
    measured = { width: 1280, height: 800 };
    view.rerender(canvasElement({ ...nodes, beyond: node('beyond', 40) }, edges));
    expect(zoomNow()).not.toBeCloseTo(0.75, 1);
    expect(zoomNow()).toBeGreaterThan(0.75);
  });
});
