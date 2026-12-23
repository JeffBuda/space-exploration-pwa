import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { lyToCanvasPx } from '@/engine/constants';
import type { StarNode } from '@/engine/mapTypes';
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
  safety: 'Safe',
  bodyCount: 1,
  resourceHints: [],
});
const NODES = { sol: node('sol', 0, 0), far: node('far', 300, 120), near: node('near', -90, 60) };

function Probe({ docked }: { docked: boolean }) {
  const { containerRef, projection, zoomBy } = useStarMapViewport({
    nodes: NODES,
    currentLocationId: 'sol',
    sheetDocked: docked,
  });
  const sol = projection.project({ x: lyToCanvasPx(0), y: lyToCanvasPx(0) });
  return (
    <div ref={containerRef} data-testid="probe" data-sol-x={sol.x}>
      <button onClick={() => zoomBy(1.25)}>zoom</button>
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
