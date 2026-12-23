import { describe, expect, it } from 'vitest';
import type { RouteEdge } from '@/engine/mapTypes';
import { buildFocusPath, pathLaneIds } from './contractFocusView';

const lane = (sourceId: string, targetId: string, distanceLY: number): RouteEdge => ({
  id: `${sourceId}--${targetId}`,
  sourceId,
  targetId,
  distanceLY,
  hasPirates: false,
});

// sol - a - b is two short hops; sol - b direct is far longer, so the cheap path goes through a.
const EDGES = [lane('sol', 'a', 2), lane('a', 'b', 2), lane('sol', 'b', 20), lane('c', 'd', 3)];

describe('pathLaneIds', () => {
  it('lists the lane of each hop in order, whichever way the lane is stored', () => {
    expect(pathLaneIds(EDGES, ['b', 'a', 'sol'])).toEqual(['a--b', 'sol--a']);
  });

  it('skips a hop that has no known lane', () => {
    expect(pathLaneIds(EDGES, ['sol', 'd'])).toEqual([]);
    expect(pathLaneIds(EDGES, ['sol'])).toEqual([]);
  });
});

describe('buildFocusPath', () => {
  it('returns the stars and lanes of the lowest-energy path, ship first', () => {
    expect(buildFocusPath(EDGES, 'sol', 'b')).toEqual({
      nodeIds: ['sol', 'a', 'b'],
      edgeIds: ['sol--a', 'a--b'],
    });
  });

  it('is just the ship when the contract is delivered here', () => {
    expect(buildFocusPath(EDGES, 'sol', 'sol')).toEqual({ nodeIds: ['sol'], edgeIds: [] });
  });

  it('is null when the destination cannot be reached over charted lanes', () => {
    expect(buildFocusPath(EDGES, 'sol', 'd')).toBeNull();
  });
});
