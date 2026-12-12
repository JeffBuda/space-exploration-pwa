import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { RouteEdge, StarNode } from '@/engine/mapTypes';
import { buildLaneIntelViews, priorLabel } from './laneRiskView';

const node = (id: string, safety: StarNode['safety']): StarNode => ({
  id,
  name: id,
  x: 0,
  y: 0,
  isDiscovered: true,
  hasSpaceport: false,
  isFrontier: false,
  safety,
  bodyCount: 1,
  resourceHints: [],
});
const edge = (a: string, b: string, hasPirates: boolean): RouteEdge => ({
  id: `${a}--${b}`,
  sourceId: a,
  targetId: b,
  distanceLY: 3,
  hasPirates,
});

describe('priorLabel', () => {
  it('reads the rate as "1 in N"', () => {
    expect(priorLabel(0.12)).toBe('≈ 1 in 8');
    expect(priorLabel(0.3)).toBe('≈ 1 in 3');
  });
});

describe('buildLaneIntelViews', () => {
  const edges = [edge('a', 'b', true), edge('b', 'c', false), edge('c', 'd', true)];
  const state = {
    ...createInitialGameState('lane-view'),
    universeNodes: {
      a: node('a', 'Safe'),
      b: node('b', 'Safe'),
      c: node('c', 'Safe'),
      d: node('d', 'Unsafe'),
    },
    universeEdges: edges,
    knownPirateEdgeIds: ['b--c'],
    knownClearEdgeIds: [],
  };

  it('reports earned intel and the prior, and a secretly pirated lane stays unknown', () => {
    const views = buildLaneIntelViews(state, edges);
    expect(views['a--b']).toEqual({ kind: 'unknown', prior: '≈ 1 in 8' });
    expect(views['b--c'].kind).toBe('pirated');
    expect(views['c--d']).toEqual({ kind: 'unknown', prior: '≈ 1 in 3' });
  });
});
