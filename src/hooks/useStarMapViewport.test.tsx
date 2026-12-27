import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { GAME_CONSTANTS, lyToCanvasPx } from '@/engine/constants';
import type { StarNode } from '@/engine/mapTypes';
import { MAP_SELECTION_PEEK_RESERVE_PX } from '@/lib/mapReveal';
import { sheetWidthPx } from '@/lib/sheetDock';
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
    useStarMapViewport({ nodes: NODES, currentLocationId: 'sol', sheetDocked: docked });
  const sol = projection.project({ x: lyToCanvasPx(0), y: lyToCanvasPx(0) });
  const far = projection.project({ x: lyToCanvasPx(300), y: lyToCanvasPx(120) });
  return (
    <div
      ref={containerRef}
      data-testid="probe"
      data-sol-x={sol.x}
      data-far-y={far.y}
      data-scale={transform.scale}
    >
      <button onClick={() => zoomBy(1.25)}>zoom</button>
      <button onClick={() => zoomTo(2)}>zoom to 2</button>
      <button onClick={() => zoomTo(1e9)}>zoom to far</button>
      <button onClick={fitChart}>fit</button>
      <button onClick={() => revealNode('far')}>reveal far</button>
      <button onClick={() => revealNode('nowhere')}>reveal nowhere</button>
    </div>
  );
}

const solX = () => Number(screen.getByTestId('probe').getAttribute('data-sol-x'));
const farY = () => Number(screen.getByTestId('probe').getAttribute('data-far-y'));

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
  const press = (name: string) =>
    act(() => {
      screen.getByRole('button', { name }).click();
    });

  it('pans a star that sits under the peeking sheet up to the sheet’s top edge', () => {
    render(<Probe docked={false} />);
    press('zoom to far');
    const edge = HEIGHT - MAP_SELECTION_PEEK_RESERVE_PX;
    expect(farY()).toBeGreaterThan(edge);
    press('reveal far');
    expect(farY()).toBeCloseTo(edge, 5);
  });

  it('leaves the view alone for a star that is already clear, or one that is not on the map', () => {
    render(<Probe docked={false} />);
    press('reveal far');
    const settled = farY();
    press('reveal far');
    expect(farY()).toBeCloseTo(settled, 5);
    press('reveal nowhere');
    expect(farY()).toBeCloseTo(settled, 5);
  });
});
