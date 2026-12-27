import { describe, expect, it } from 'vitest';
import { lyToCanvasPx } from '@/engine/constants';
import type { StarNode } from '@/engine/mapTypes';
import { probeCanvasPoint, systemCanvasPoint } from './probeMapPoint';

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

const NODES = { a: node('a', 0, 0), b: node('b', 10, 20) };

describe('probeCanvasPoint', () => {
  it('interpolates along the lane by how far the probe has flown', () => {
    expect(probeCanvasPoint({ fromNodeId: 'a', toNodeId: 'b', progressRatio: 0.5 }, NODES)).toEqual(
      { x: lyToCanvasPx(5), y: lyToCanvasPx(10) }
    );
  });

  it('pins the probe to the last system when the lane ends off the map', () => {
    expect(
      probeCanvasPoint({ fromNodeId: 'a', toNodeId: 'zz', progressRatio: 0.9 }, NODES)
    ).toEqual({ x: lyToCanvasPx(0), y: lyToCanvasPx(0) });
  });

  it('draws nothing when the probe has not left a known system', () => {
    expect(
      probeCanvasPoint({ fromNodeId: 'zz', toNodeId: 'b', progressRatio: 0.5 }, NODES)
    ).toBeNull();
  });
});

describe('systemCanvasPoint', () => {
  it('gives a known star its canvas point and an unknown one nothing', () => {
    expect(systemCanvasPoint(NODES, 'b')).toEqual({ x: lyToCanvasPx(10), y: lyToCanvasPx(20) });
    expect(systemCanvasPoint(NODES, 'zz')).toBeNull();
  });
});
