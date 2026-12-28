import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { GAME_CONSTANTS, lyToCanvasPx } from '@/engine/constants';
import type { StarNode } from '@/engine/mapTypes';
import { MAP_SELECTION_PEEK_RESERVE_PX } from '@/lib/mapReveal';
import { focalPoint } from '@/lib/shipFocus';
import { sheetWidthPx } from '@/lib/sheetDock';
import type { MapFocusRequest } from '@/lib/probeMapPoint';
import { useStarMapViewport } from './useStarMapViewport';

const WIDTH = 1200;
const HEIGHT = 700;
const node = (id: string, x: number, y: number): StarNode => ({
  id,
  name: id,
  x,
  y,
  isDiscovered: true,
  hasSpaceport: false,
  isFrontier: false,
  bodyCount: 1,
});
const NODES = { sol: node('sol', 0, 0), far: node('far', 300, 120), near: node('near', -90, 60) };

function Probe({ docked }: { docked: boolean }) {
  const { containerRef, projection, zoomBy, zoomTo, fitChart, revealNode, transform } =
    useStarMapViewport({
      nodes: NODES,
      currentLocationId: 'sol',
      sheetDocked: docked,
    });
  const sol = projection.project({ x: lyToCanvasPx(0), y: lyToCanvasPx(0) });
  const at = (id: keyof typeof NODES) =>
    projection.project({ x: lyToCanvasPx(NODES[id].x), y: lyToCanvasPx(NODES[id].y) });
  return (
    <div
      ref={containerRef}
      data-testid="probe"
      data-sol-x={sol.x}
      data-near-y={at('near').y}
      data-far-y={at('far').y}
      data-scale={transform.scale}
    >
      <button onClick={() => revealNode('far')}>reveal far</button>
      <button onClick={() => revealNode('near')}>reveal near</button>
      <button onClick={() => revealNode('missing')}>reveal missing</button>
      <button onClick={() => zoomBy(1.25)}>zoom</button>
      <button onClick={() => zoomTo(2)}>zoom to 2</button>
      <button onClick={() => zoomTo(1e9)}>zoom to far</button>
      <button onClick={fitChart}>fit</button>
    </div>
  );
}

const solX = () => Number(screen.getByTestId('probe').getAttribute('data-sol-x'));

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private readonly cb: ResizeObserverCallback) {}
      observe() {
        this.cb([{ contentRect: { width: WIDTH, height: HEIGHT } } as ResizeObserverEntry], this);
      }
      unobserve() {}
      disconnect() {}
    }
  );
});
afterEach(() => vi.unstubAllGlobals());

describe('useStarMapViewport with a docked sheet', () => {
  it('opens with the ship centred in the part of the map left of the sheet', () => {
    render(<Probe docked />);
    expect(solX()).toBeCloseTo((WIDTH - sheetWidthPx(WIDTH)) / 2, 0);
  });

  it('reframes the ship into the visible part when the sheet opens, and back when it closes', () => {
    const { rerender } = render(<Probe docked={false} />);
    const open = (docked: boolean) => act(() => rerender(<Probe docked={docked} />));
    open(true);
    expect(solX()).toBeCloseTo((WIDTH - sheetWidthPx(WIDTH)) / 2, 0);
    open(false);
    expect(solX()).not.toBeCloseTo((WIDTH - sheetWidthPx(WIDTH)) / 2, 0);
  });

  it('leaves the view alone once the player has zoomed', () => {
    const { rerender } = render(<Probe docked={false} />);
    act(() => {
      screen.getByRole('button', { name: 'zoom' }).click();
    });
    const before = solX();
    act(() => rerender(<Probe docked />));
    expect(solX()).toBeCloseTo(before, 5);
  });
});

describe('useStarMapViewport fitChart', () => {
  it('zooms out to the whole chart from a deep zoom and keeps the view the player chose', () => {
    render(<Probe docked={false} />);
    act(() => screen.getByRole('button', { name: 'zoom' }).click());
    const zoomed = Number(screen.getByTestId('probe').getAttribute('data-scale'));
    act(() => screen.getByRole('button', { name: 'fit' }).click());
    const fitted = Number(screen.getByTestId('probe').getAttribute('data-scale'));
    expect(fitted).toBeLessThan(zoomed);
    expect(fitted).toBeGreaterThan(0);
  });
});

describe('useStarMapViewport zoomTo', () => {
  const scale = () => Number(screen.getByTestId('probe').getAttribute('data-scale'));
  const press = (name: string) => act(() => screen.getByRole('button', { name }).click());

  it('sets the zoom outright, whatever it was, and keeps the centre of the map fixed', () => {
    render(<Probe docked={false} />);
    press('zoom to 2');
    expect(scale()).toBe(2);
    const centreOf = (x: number) => (WIDTH / 2 - x) / scale();
    const before = centreOf(solX());
    press('zoom');
    expect(scale()).toBeCloseTo(2.5, 9);
    expect(centreOf(solX())).toBeCloseTo(before, 6);
  });

  it('stops at the closest zoom the map allows', () => {
    render(<Probe docked={false} />);
    press('zoom to far');
    expect(scale()).toBe(GAME_CONSTANTS.MAX_MAP_ZOOM);
  });

  it('counts as the player moving the map, so a docking sheet no longer reframes it', () => {
    const { rerender } = render(<Probe docked={false} />);
    press('zoom to 2');
    const before = solX();
    act(() => rerender(<Probe docked />));
    expect(solX()).toBeCloseTo(before, 5);
  });
});

describe('useStarMapViewport revealNode', () => {
  const y = (id: 'near' | 'far') =>
    Number(screen.getByTestId('probe').getAttribute(`data-${id}-y`));
  const press = (name: string) => act(() => screen.getByRole('button', { name }).click());
  const CLEAR_BOTTOM = HEIGHT - MAP_SELECTION_PEEK_RESERVE_PX;

  it('lifts a star below the sheet’s top edge to that edge', () => {
    render(<Probe docked={false} />);
    press('zoom to far');
    expect(y('far')).toBeGreaterThan(CLEAR_BOTTOM);
    press('reveal far');
    expect(y('far')).toBeCloseTo(CLEAR_BOTTOM, 1);
  });

  it('leaves a star that is already clear where it is', () => {
    render(<Probe docked={false} />);
    const before = y('near');
    expect(before).toBeLessThan(CLEAR_BOTTOM);
    press('reveal near');
    expect(y('near')).toBe(before);
  });

  it('ignores a star the map does not show', () => {
    render(<Probe docked={false} />);
    const before = y('far');
    press('reveal missing');
    expect(y('far')).toBe(before);
  });

  it('counts as the player moving the map, so a docking sheet no longer reframes it', () => {
    const { rerender } = render(<Probe docked={false} />);
    press('zoom to far');
    press('reveal far');
    const before = solX();
    act(() => rerender(<Probe docked />));
    expect(solX()).toBe(before);
  });
});

describe('useStarMapViewport focusRequest', () => {
  const FAR = { x: lyToCanvasPx(300), y: lyToCanvasPx(120) };

  function Focus({ request }: { request: MapFocusRequest | null }) {
    const { containerRef, projection } = useStarMapViewport({
      nodes: NODES,
      currentLocationId: 'sol',
      focusRequest: request,
    });
    const at = projection.project(FAR);
    const sol = projection.project({ x: 0, y: 0 });
    return (
      <div ref={containerRef} data-testid="focus" data-x={at.x} data-y={at.y} data-sol-x={sol.x} />
    );
  }

  const at = () => {
    const el = screen.getByTestId('focus');
    return { x: Number(el.getAttribute('data-x')), y: Number(el.getAttribute('data-y')) };
  };

  it('centres the requested point once', () => {
    const { rerender } = render(<Focus request={null} />);
    act(() => rerender(<Focus request={{ id: 1, point: FAR }} />));
    const focal = focalPoint({ width: WIDTH, height: HEIGHT });
    expect(at().x).toBeCloseTo(focal.x, 0);
    expect(at().y).toBeCloseTo(focal.y, 0);
  });

  it('does not recentre on the same request, so the player can pan away', () => {
    const request = { id: 1, point: FAR };
    const { rerender } = render(<Focus request={null} />);
    act(() => rerender(<Focus request={request} />));
    const centred = at();
    act(() => rerender(<Focus request={{ ...request }} />));
    expect(at()).toEqual(centred);
  });

  it('centres again on a new request for another point', () => {
    const { rerender } = render(<Focus request={{ id: 1, point: FAR }} />);
    act(() => rerender(<Focus request={{ id: 2, point: { x: 0, y: 0 } }} />));
    expect(Number(screen.getByTestId('focus').getAttribute('data-sol-x'))).toBeCloseTo(
      WIDTH / 2,
      0
    );
  });

  it('ignores a request that was already served before the map mounted', () => {
    const { rerender } = render(<Focus request={{ id: 4, point: FAR }} />);
    const opening = at();
    act(() => rerender(<Focus request={{ id: 4, point: FAR }} />));
    expect(at()).toEqual(opening);
  });
});
