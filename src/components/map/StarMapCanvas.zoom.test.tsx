import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { GAME_CONSTANTS, lyToCanvasPx } from '@/engine/constants';
import type { RouteEdge, StarNode } from '@/engine/mapTypes';
import { scaleOf, stubPointerEvents, translateOf } from '@/test/mapDom';
import { zoomMap, zoomSlider } from '@/test/mapZoom';
import { StarMapCanvas } from './StarMapCanvas';
import { MAP_ZOOM_TIER_START } from '@/lib/mapZoomTier';
import { MAP_LABEL_FONT_PX } from './StarNodeLabel';

const node = (id: string, x: number, extra: Partial<StarNode> = {}): StarNode => ({
  id,
  name: id.toUpperCase(),
  x,
  y: 0,
  isDiscovered: true,
  hasSpaceport: false,
  isFrontier: false,
  bodyCount: 1,
  ...extra,
});

const { FIT_VIEWPORT_PADDING_PX } = GAME_CONSTANTS;
/** Canvas px per map light-year, render spacing included. */
const PX_PER_LY = lyToCanvasPx(1);
/** Mirrors the hook's auto-fit label allowance (px) around the cluster. */
const FIT_LABEL_ALLOWANCE_X = 64;

/** The near star's distance from Sol, in map LY; the far star must sit beyond it on both phone and desktop. */
const NEAR_LY = 1;

/** A cluster whose width exactly fills the auto-fit area, so the map opens at 1.0x. */
function clusterFor(width: number) {
  const spanLY = (width - (FIT_VIEWPORT_PADDING_PX + FIT_LABEL_ALLOWANCE_X) * 2) / PX_PER_LY;
  const nodes = {
    sol: node('sol', 0),
    near: node('near', NEAR_LY),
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

/** The desktop deck zooms with buttons in a top bar; every narrower layout zooms with the side rail's slider. */
function renderMap(width: number, desktop: boolean) {
  const { nodes, edges } = clusterFor(width);
  render(
    <StarMapCanvas
      nodes={nodes}
      edges={edges}
      currentLocationId="sol"
      routeAnchorId="sol"
      activeRoute={['far']}
      inspectedNodeId={null}
      unifiedInteraction={desktop}
      onNodeTap={() => {}}
    />
  );
}

const zoomIn = () => zoomMap('in');
const zoomOut = () => zoomMap('out');
const canvas = () => screen.getByTestId('star-map-canvas');
const viewportEl = () => screen.getByTestId('star-map-viewport');
const star = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}`) });
const starX = (name: string) => translateOf(star(name)).x;
const gap = () => starX('NEAR') - starX('SOL');
/** Exact zoom, derived from the projected spacing of Sol and the near star. */
const zoomNow = () => gap() / (NEAR_LY * PX_PER_LY);

const ZOOM_STEP = GAME_CONSTANTS.MAP_ZOOM_STEP;

/** Zoom states: widest legal, below the declutter threshold, auto-fit 1.0x, and close-up.
 *  Steps are multiplicative, so this lands within one step of `target` (or on a limit). */
function goToZoom(target: number) {
  while (zoomNow() < target / Math.sqrt(ZOOM_STEP) && zoomNow() < GAME_CONSTANTS.MAX_MAP_ZOOM) {
    zoomIn();
  }
  while (zoomNow() > target * Math.sqrt(ZOOM_STEP) && zoomNow() > GAME_CONSTANTS.MIN_MAP_ZOOM) {
    zoomOut();
  }
}

describe.each([
  ['iOS portrait 390x844', IOS],
  ['desktop 1280x800', DESKTOP],
])('Star Map zoom projection (%s)', (_label, viewport) => {
  beforeEach(() => {
    stubMeasuredCanvas(viewport);
    stubPointerEvents();
    renderMap(viewport.width, viewport === DESKTOP);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('adds spacing between dense nearby stars as you zoom in, one step at a time', () => {
    const natural = gap();
    zoomIn();
    expect(gap() / natural).toBeCloseTo(ZOOM_STEP, 3);
    zoomIn();
    expect(gap() / natural).toBeCloseTo(ZOOM_STEP ** 2, 3);
    zoomOut();
    zoomOut();
    expect(gap()).toBeCloseTo(natural, 3);
  });

  it('never puts a scale() on the scene: zoom does not inflate text or strokes', () => {
    for (const zoom of [0.25, 1, 3]) {
      goToZoom(zoom);
      expect(screen.getByTestId('star-map-scene')).not.toHaveAttribute('transform');
    }
  });

  it('keeps label font sizes fixed and the glyph scale inside the clamped band', () => {
    expect(scaleOf(screen.getByText('NEAR').closest('.map-glyph') as Element)).toBeCloseTo(1, 6);
    for (const zoom of [0.25, 1, 3]) {
      goToZoom(zoom);
      const name = screen.getByText('NEAR');
      expect(name).toHaveAttribute('font-size', String(MAP_LABEL_FONT_PX));
      const glyph = name.closest('.map-glyph');
      expect(glyph).not.toBeNull();
      const g = scaleOf(glyph as Element) ?? NaN;
      expect(g).toBeGreaterThanOrEqual(GAME_CONSTANTS.MAP_GLYPH_MIN_SCALE);
      expect(g).toBeLessThanOrEqual(GAME_CONSTANTS.MAP_GLYPH_MAX_SCALE);
    }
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
    expect(canvas()).toHaveAttribute('data-zoom-tier', 'sector');
    const label = (text: string) => screen.getByText(text).closest('.star-map-label');
    // Current system and route stops stay readable; an off-route star's name may fade.
    expect(label('SOL')).toHaveAttribute('data-essential', 'true');
    expect(label('FAR')).toHaveAttribute('data-essential', 'true');
    expect(label('NEAR')).toHaveAttribute('data-essential', 'false');
    // Lane pills never fade; only the planned lane and lanes with room keep one. Tags stay in the DOM.
    expect(screen.getAllByTestId('lane-distance').map((p) => p.textContent)).toEqual(['9 LY']);
    expect(screen.getByText('PORT')).toBeInTheDocument();
    goToZoom(1);
    expect(canvas()).toHaveAttribute('data-low-zoom', 'false');
    expect(canvas()).toHaveAttribute('data-zoom-tier', 'nav');
  });

  it('zoom buttons keep the centre of the visible map fixed', () => {
    const centerX = viewport.width / 2;
    const canvasUnder = (starScreenX: number, zoom: number) => (centerX - starScreenX) / zoom;
    const zoomBefore = zoomNow();
    const under = canvasUnder(starX('SOL'), zoomBefore);
    zoomIn();
    expect(starX('SOL') + under * zoomNow()).toBeCloseTo(centerX, 0);
  });

  it('zoom controls leave a ship the ship button centred exactly where it is', () => {
    const button = screen.getByTestId('ship-focus-button');
    expect(button).toHaveAttribute('data-step', 'recenter');
    fireEvent.click(button);
    const sol = () => translateOf(star('SOL'));
    const centred = sol();
    expect(centred.x).toBeCloseTo(viewport.width / 2, 0);
    expect(centred.y).toBeCloseTo(viewport.height * 0.45, 0);
    for (const zoom of [zoomIn, zoomIn, zoomIn, zoomOut, zoomOut, zoomOut, zoomOut, zoomOut]) {
      zoom();
      expect(sol().x).toBeCloseTo(centred.x, 0);
      expect(sol().y).toBeCloseTo(centred.y, 0);
    }
    expect(button).not.toHaveAttribute('data-step', 'recenter');
  });

  it('wheel zoom is anchored on the cursor', () => {
    const cursor = { clientX: viewport.width * 0.7, clientY: 200 };
    const before = zoomNow();
    const under = (cursor.clientX - starX('SOL')) / before;
    fireEvent.wheel(viewportEl(), { deltaY: -100, ...cursor });
    expect(zoomNow()).toBeGreaterThan(before);
    expect(starX('SOL') + under * zoomNow()).toBeCloseTo(cursor.clientX, 0);
    fireEvent.wheel(viewportEl(), { deltaY: 100, ...cursor });
    expect(zoomNow()).toBeCloseTo(before, 1);
  });

  it('pinch doubles the zoom around the pinch midpoint', () => {
    expect(zoomNow()).toBeCloseTo(1, 1);
    const mid = 200; // midpoint of the two fingers once the pinch has spread
    const under = (mid - starX('SOL')) / zoomNow();
    const down = (id: number, x: number) =>
      fireEvent.pointerDown(viewportEl(), { pointerId: id, clientX: x, clientY: 200 });
    const move = (id: number, x: number) =>
      fireEvent.pointerMove(viewportEl(), { pointerId: id, clientX: x, clientY: 200 });
    down(1, 100);
    down(2, 200);
    move(2, 200); // baseline: 100px apart (no movement yet)
    move(2, 300); // 100 -> 200px apart, midpoint stays 200
    fireEvent.pointerUp(viewportEl(), { pointerId: 1 });
    fireEvent.pointerUp(viewportEl(), { pointerId: 2 });
    expect(zoomNow()).toBeCloseTo(2, 1);
    expect(starX('SOL') + under * zoomNow()).toBeCloseTo(mid, 0);
  });

  it('single-finger pan shifts every star together without changing spacing', () => {
    goToZoom(1);
    const spacing = gap();
    const solBefore = starX('SOL');
    fireEvent.pointerDown(viewportEl(), { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(viewportEl(), { pointerId: 1, clientX: 60, clientY: 100 });
    fireEvent.pointerUp(viewportEl(), { pointerId: 1 });
    expect(starX('SOL')).toBeCloseTo(solBefore - 40, 3);
    expect(gap()).toBeCloseTo(spacing, 3);
  });

  it('pan is unbounded: the stars can be dragged far past the edge of the viewport', () => {
    goToZoom(3);
    const solBefore = starX('SOL');
    fireEvent.pointerDown(viewportEl(), { pointerId: 1, clientX: 0, clientY: 100 });
    fireEvent.pointerMove(viewportEl(), { pointerId: 1, clientX: 9000, clientY: 100 });
    fireEvent.pointerMove(viewportEl(), { pointerId: 1, clientX: 18000, clientY: 100 });
    fireEvent.pointerUp(viewportEl(), { pointerId: 1 });
    expect(starX('SOL')).toBeCloseTo(solBefore + 18000, 3);
  });

  it('zoom controls stop at the zoom limits', () => {
    for (let i = 0; i < 40; i++) zoomIn();
    expect(zoomNow()).toBeCloseTo(GAME_CONSTANTS.MAX_MAP_ZOOM, 3);
    for (let i = 0; i < 40; i++) zoomOut();
    expect(zoomNow()).toBeCloseTo(GAME_CONSTANTS.MIN_MAP_ZOOM, 3);
    if (viewport === DESKTOP)
      expect(screen.getByRole('button', { name: 'Zoom out' })).toBeDisabled();
    else expect(zoomSlider()).toHaveAttribute('aria-valuenow', '0');
  });

  it('one ship button: re-centres first, then zooms to the system orbit, then rests', () => {
    const button = () => screen.getByTestId('ship-focus-button');
    expect(button()).toHaveAttribute('data-step', 'recenter');
    const zoomBefore = zoomNow();
    fireEvent.click(button());
    expect(zoomNow()).toBeCloseTo(zoomBefore, 3);
    expect(starX('SOL')).toBeCloseTo(viewport.width / 2, 0);
    expect(button()).toHaveAccessibleName('Zoom to system orbit');
    fireEvent.click(button());
    expect(zoomNow()).toBeGreaterThanOrEqual(MAP_ZOOM_TIER_START.deep - 0.001);
    expect(starX('SOL')).toBeCloseTo(viewport.width / 2, 0);
    expect(button()).toHaveAccessibleName('Ship centered');
    expect(button()).toBeDisabled();
  });

  it('panning the ship off centre wakes the ship button up again', () => {
    const button = () => screen.getByTestId('ship-focus-button');
    fireEvent.click(button());
    fireEvent.click(button());
    expect(button()).toHaveAttribute('data-step', 'locked');
    fireEvent.pointerDown(viewportEl(), { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(viewportEl(), { pointerId: 1, clientX: 60, clientY: 100 });
    fireEvent.pointerUp(viewportEl(), { pointerId: 1 });
    expect(button()).toHaveAttribute('data-step', 'recenter');
  });

  it('has the controls its layout calls for, and no others', () => {
    const zoomButtons = screen.queryAllByRole('button', { name: /^Zoom (in|out)$/ });
    const sliders = screen.queryAllByRole('slider', { name: 'Map zoom' });
    expect(zoomButtons).toHaveLength(viewport === DESKTOP ? 2 : 0);
    expect(sliders).toHaveLength(viewport === DESKTOP ? 0 : 1);
    expect(screen.queryByTestId('map-side-rail') !== null).toBe(viewport !== DESKTOP);
  });

  it('Re-center Ship still works after zooming in', () => {
    goToZoom(2);
    const zoomed = zoomNow();
    fireEvent.click(screen.getByRole('button', { name: /Re-center Ship/ }));
    expect(zoomNow()).toBeCloseTo(zoomed, 3);
    expect(starX('SOL')).toBeCloseTo(viewport.width / 2, 0);
  });
});

describe('Star Map ship button across a resize', () => {
  let resize: (size: Viewport) => void = () => {};
  const button = () => screen.getByTestId('ship-focus-button');
  const solY = () => translateOf(star('SOL')).y;

  beforeEach(() => {
    const callbacks: ResizeObserverCallback[] = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private readonly cb: ResizeObserverCallback) {
          callbacks.push(cb);
        }
        observe() {
          this.cb([{ contentRect: IOS } as ResizeObserverEntry], this);
        }
        unobserve() {}
        disconnect() {}
      }
    );
    resize = (size) =>
      act(() => {
        callbacks.forEach((cb) => {
          cb([{ contentRect: size } as ResizeObserverEntry], {} as ResizeObserver);
        });
      });
    stubPointerEvents();
    renderMap(IOS.width, false);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('keeps a centred ship centred when the map grows or shrinks, so the button stays at rest', () => {
    fireEvent.click(button());
    fireEvent.click(button());
    expect(button()).toHaveAttribute('data-step', 'locked');
    resize({ width: IOS.width, height: 700 });
    expect(solY()).toBeCloseTo(700 * 0.45, 0);
    expect(button()).toHaveAttribute('data-step', 'locked');
  });

  it('leaves a view the player panned away alone when the map resizes', () => {
    fireEvent.click(button());
    fireEvent.click(button());
    fireEvent.pointerDown(viewportEl(), { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(viewportEl(), { pointerId: 1, clientX: 100, clientY: 160 });
    fireEvent.pointerUp(viewportEl(), { pointerId: 1 });
    const before = solY();
    resize({ width: IOS.width, height: 700 });
    expect(solY()).toBeCloseTo(before, 3);
    expect(button()).toHaveAttribute('data-step', 'recenter');
  });
});

/** A far star so distant that no fixed zoom floor could show it beside Sol on either screen. */
const VAST_FAR_LY = 3000;

function renderVastMap() {
  const nodes = {
    sol: node('sol', 0),
    near: node('near', NEAR_LY),
    far: node('far', VAST_FAR_LY, { hasSpaceport: true }),
  };
  const edges: RouteEdge[] = [
    { id: 'sol-near', sourceId: 'sol', targetId: 'near', distanceLY: 3, hasPirates: false },
    { id: 'sol-far', sourceId: 'sol', targetId: 'far', distanceLY: 9, hasPirates: false },
  ];
  render(
    <StarMapCanvas
      nodes={nodes}
      edges={edges}
      currentLocationId="sol"
      routeAnchorId="sol"
      activeRoute={['far']}
      inspectedNodeId={null}
      unifiedInteraction
      onNodeTap={() => {}}
    />
  );
}

const farSpanPx = () => starX('FAR') - starX('SOL');
const allStarsOnScreen = (width: number) =>
  ['SOL', 'NEAR', 'FAR'].every((name) => starX(name) >= 0 && starX(name) <= width);

describe.each([
  ['iOS portrait 390x844', IOS],
  ['desktop 1280x800', DESKTOP],
])('Star Map zoom floor on a vast chart (%s)', (_label, viewport) => {
  beforeEach(() => {
    stubMeasuredCanvas(viewport);
    stubPointerEvents();
    renderVastMap();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('zooms out past the fixed floor until every star is on screen, then stops', () => {
    expect(allStarsOnScreen(viewport.width)).toBe(false);
    for (let i = 0; i < 60; i++) {
      if (screen.getByRole('button', { name: 'Zoom out' }).hasAttribute('disabled')) break;
      zoomOut();
    }
    expect(screen.getByRole('button', { name: 'Zoom out' })).toBeDisabled();
    expect(allStarsOnScreen(viewport.width)).toBe(true);
    expect(farSpanPx() / (VAST_FAR_LY * PX_PER_LY)).toBeLessThan(GAME_CONSTANTS.MIN_MAP_ZOOM);
  });

  it('Show whole chart lands on the same widest view and keeps zoom-out disabled', () => {
    fireEvent.click(screen.getByRole('button', { name: 'Show whole chart' }));
    expect(allStarsOnScreen(viewport.width)).toBe(true);
    expect(screen.getByRole('button', { name: 'Zoom out' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Zoom in' })).toBeEnabled();
  });

  it('panning and re-centering keep the widest zoom instead of snapping back to the old floor', () => {
    fireEvent.click(screen.getByRole('button', { name: 'Show whole chart' }));
    const span = farSpanPx();
    fireEvent.pointerDown(viewportEl(), { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(viewportEl(), { pointerId: 1, clientX: 60, clientY: 100 });
    fireEvent.pointerUp(viewportEl(), { pointerId: 1 });
    expect(farSpanPx()).toBeCloseTo(span, 3);
    fireEvent.click(screen.getByRole('button', { name: /Re-center Ship/ }));
    expect(farSpanPx()).toBeCloseTo(span, 3);
  });

  it('pinching the fingers together reaches the widest view too', () => {
    const pointer = (type: 'Down' | 'Move' | 'Up', id: number, x: number) =>
      fireEvent[`pointer${type}`](viewportEl(), { pointerId: id, clientX: x, clientY: 200 });
    const pinchTogether = () => {
      pointer('Down', 1, 100);
      pointer('Down', 2, 300);
      pointer('Move', 2, 300);
      pointer('Move', 2, 110);
      pointer('Up', 1, 100);
      pointer('Up', 2, 110);
    };
    pinchTogether();
    pinchTogether();
    expect(screen.getByRole('button', { name: 'Zoom out' })).toBeDisabled();
    expect(Math.abs(farSpanPx())).toBeLessThan(viewport.width);
  });
});
