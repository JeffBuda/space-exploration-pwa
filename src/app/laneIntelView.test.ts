import { describe, expect, it } from 'vitest';
import { piratedLaneIds } from './laneIntelView';
import type { RouteEdge } from '@/engine/mapTypes';

const edge = (id: string, hasPirates: boolean): RouteEdge => ({
  id,
  sourceId: 'a',
  targetId: 'b',
  distanceLY: 1,
  hasPirates,
});

describe('piratedLaneIds', () => {
  it('lists only lanes the player knows are pirated, whatever the seed says', () => {
    const edges = [edge('a--b', true), edge('b--c', true), edge('c--d', false)];
    const known = { knownPirateEdgeIds: ['b--c', 'x--y'], knownClearEdgeIds: ['c--d'] };
    expect(piratedLaneIds(known, edges)).toEqual(['b--c']);
    expect(piratedLaneIds({ knownPirateEdgeIds: [], knownClearEdgeIds: [] }, edges)).toEqual([]);
  });
});
