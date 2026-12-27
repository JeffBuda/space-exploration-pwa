import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { GAME_CONSTANTS } from '@/engine/constants';
import type { RouteEdge, StarNode } from '@/engine/mapTypes';
import { stubPointerEvents, translateOf } from '@/test/mapDom';
import { zoomSlider } from '@/test/mapZoom';
import { StarMapCanvas, type StarMapCanvasProps } from './StarMapCanvas';

const PHONE = { width: 390, height: 844 };
const TRACK = { top: 0, height: 300 };
const THUMB_HALF = 14;
const VAST_FAR_LY = 3000;

const node = (id: string, x: number): StarNode => ({
  id,
  name: id.toUpperCase(),
  x,
  y: 0,
  isDiscovered: true,
  hasSpaceport: false,
  isFrontier: false,
  bodyCount: 1,
});

const lane = (id: string, target: string): RouteEdge => ({
  id,
  sourceId: 'sol',
  targetId: target,
  distanceLY: 3,
  hasPirates: false,
});

function renderCanvas(extra: Partial<StarMapCanvasProps> = {}, farLY = 40) {
  const nodes = { sol: node('sol', 0), near: node('near', 1), far: node('far', farLY) };
  render(
    <StarMapCanvas
      nodes={nodes}
      edges={[lane('sol-near', 'near'), lane('sol-far', 'far')]}
      currentLocationId="sol"
      routeAnchorId="sol"
      activeRoute={[]}
      inspectedNodeId={null}
      onNodeTap={() => {}}
      {...extra}
    />
  );
}

/** The slider's track is 300px tall at the top of the page; jsdom has no layout of its own. */
function measureSlider() {
  zoomSlider().getBoundingClientRect = () =>
    ({ ...TRACK, bottom: TRACK.height, left: 0, right: 44, width: 44, x: 0, y: 0 }) as DOMRect;
}

const pressSliderAt = (fraction: number) =>
  fireEvent.pointerDown(zoomSlider(), {
    pointerId: 1,
    clientY: THUMB_HALF + (TRACK.height - 2 * THUMB_HALF) * (1 - fraction),
  });
const readout = () => zoomSlider().getAttribute('aria-valuetext');
const starX = (name: string) =>
  translateOf(screen.getByRole('button', { name: new RegExp(`^${name}`) })).x;

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private readonly cb: ResizeObserverCallback) {}
      observe() {
        this.cb([{ contentRect: PHONE } as ResizeObserverEntry], this);
      }
      unobserve() {}
      disconnect() {}
    }
  );
  stubPointerEvents();
});
afterEach(() => vi.unstubAllGlobals());

describe('StarMapCanvas side rail', () => {
  it('puts the controls in a rail beside the map, not a bar above it', () => {
    renderCanvas();
    const rail = screen.getByTestId('map-side-rail');
    const viewport = screen.getByTestId('star-map-viewport');
    expect(rail.parentElement).toBe(viewport.parentElement?.parentElement);
    expect(viewport.parentElement?.nextElementSibling).toBe(rail);
    expect(screen.queryByRole('button', { name: 'Show whole chart' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Zoom (in|out)$/ })).not.toBeInTheDocument();
  });

  it('holds only the ship button and the zoom slider, with no Edit or View switch', () => {
    renderCanvas();
    const rail = screen.getByTestId('map-side-rail');
    expect(within(rail).getAllByRole('button')).toEqual([screen.getByTestId('ship-focus-button')]);
    expect(within(rail).getByRole('slider', { name: 'Map zoom' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'View' })).not.toBeInTheDocument();
  });

  it('draws the selection sheet in the map column, left of the rail', () => {
    renderCanvas({ sheet: <p>Sheet</p> });
    const slot = screen.getByTestId('selection-sheet-slot');
    expect(slot).toHaveTextContent('Sheet');
    expect(slot.className).toContain('bottom-0');
    expect(slot.parentElement).toBe(screen.getByTestId('star-map-viewport').parentElement);
    expect(slot.parentElement?.nextElementSibling).toBe(screen.getByTestId('map-side-rail'));
  });

  it('draws no sheet slot without a sheet', () => {
    renderCanvas();
    expect(screen.queryByTestId('selection-sheet-slot')).not.toBeInTheDocument();
  });

  it('zooms to the closest view at the top of the slider and the widest at the bottom', () => {
    renderCanvas();
    measureSlider();
    pressSliderAt(1);
    expect(readout()).toBe(`${GAME_CONSTANTS.MAX_MAP_ZOOM.toFixed(1)}x`);
    pressSliderAt(0);
    expect(zoomSlider()).toHaveAttribute('aria-valuenow', '0');
    expect(readout()).toBe(`${GAME_CONSTANTS.MIN_MAP_ZOOM.toFixed(2)}x`);
  });

  it('spreads the stars apart as the thumb climbs, around the centre of the map', () => {
    renderCanvas();
    measureSlider();
    pressSliderAt(0.4);
    const gapLow = starX('NEAR') - starX('SOL');
    pressSliderAt(0.8);
    const gapHigh = starX('NEAR') - starX('SOL');
    expect(gapHigh).toBeGreaterThan(gapLow * 10);
  });

  it('follows a drag of the thumb, and the thumb follows later zooms', () => {
    renderCanvas();
    measureSlider();
    pressSliderAt(0.5);
    fireEvent.pointerMove(zoomSlider(), { pointerId: 1, clientY: THUMB_HALF });
    expect(readout()).toBe(`${GAME_CONSTANTS.MAX_MAP_ZOOM.toFixed(1)}x`);
    fireEvent.pointerUp(zoomSlider(), { pointerId: 1 });
    fireEvent.keyDown(zoomSlider(), { key: 'ArrowDown' });
    expect(readout()).toBe(
      (GAME_CONSTANTS.MAX_MAP_ZOOM / GAME_CONSTANTS.MAP_ZOOM_STEP).toFixed(1) + 'x'
    );
  });

  it('reaches every star on a vast chart with Home, below the fixed zoom floor', () => {
    renderCanvas({}, VAST_FAR_LY);
    expect(starX('FAR')).toBeGreaterThan(PHONE.width);
    fireEvent.keyDown(zoomSlider(), { key: 'End' });
    fireEvent.keyDown(zoomSlider(), { key: 'Home' });
    expect(zoomSlider()).toHaveAttribute('aria-valuenow', '0');
    for (const name of ['SOL', 'NEAR', 'FAR']) {
      expect(starX(name)).toBeGreaterThanOrEqual(0);
      expect(starX(name)).toBeLessThanOrEqual(PHONE.width);
    }
    const [first] = (readout() ?? '').split('x');
    expect(Number(first)).toBeLessThan(GAME_CONSTANTS.MIN_MAP_ZOOM);
  });
});

describe('StarMapCanvas controls placement', () => {
  it('keeps the desktop top bar, with zoom buttons and Show whole chart, and no rail', () => {
    renderCanvas({ unifiedInteraction: true });
    expect(screen.queryByTestId('map-side-rail')).not.toBeInTheDocument();
    expect(screen.queryByRole('slider', { name: 'Map zoom' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Zoom in' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Zoom out' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show whole chart' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
  });

  it('floats the bar over a map that asks for floating controls, instead of the rail', () => {
    renderCanvas({ floatingControls: true });
    expect(screen.queryByTestId('map-side-rail')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Zoom in' })).toBeInTheDocument();
    expect(screen.getByTestId('ship-focus-button')).toBeInTheDocument();
  });
});
