import { describe, expect, it } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine';
import type { RouteEdge, StarNode } from '@/engine/mapTypes';
import { jobBoard } from '@/test/gameFixtures';
import { buildTransitMapView } from './transitMapView';

const nodes: Record<string, StarNode> = jobBoard.universeNodes;
const edges: RouteEdge[] = [...jobBoard.universeEdges];

function inTransit(): GameState {
  const edge = edges[0];
  return {
    ...jobBoard,
    gamePhase: 'IN_TRANSIT',
    currentLocationId: edge.sourceId,
    activeRoute: [edge.targetId],
    activeHop: {
      fromNodeId: edge.sourceId,
      toNodeId: edge.targetId,
      remainingSeconds: 30,
      totalSeconds: 60,
      energyCost: 5,
    },
  };
}

describe('buildTransitMapView', () => {
  it('passes the map graph and anchors the course on the hop destination', () => {
    const state = inTransit();
    const view = buildTransitMapView(state, nodes, edges);
    expect(view.nodes).toBe(nodes);
    expect(view.edges).toBe(edges);
    expect(view.currentLocationId).toBe(state.currentLocationId);
    expect(view.routeAnchorId).toBe(edges[0].targetId);
    expect(view.activeRoute).toEqual([edges[0].targetId]);
  });

  it('puts the ship mid-lane at the hop progress', () => {
    const view = buildTransitMapView(inTransit(), nodes, edges);
    expect(view.activeTransit).toMatchObject({
      fromNodeId: edges[0].sourceId,
      toNodeId: edges[0].targetId,
    });
    expect(view.activeTransit?.progressRatio).toBeCloseTo(0.5, 5);
  });

  it('carries the pirate lanes, node tags and zoom detail the Nav map shows', () => {
    const view = buildTransitMapView(inTransit(), nodes, edges);
    expect(Array.isArray(view.piratedEdgeIds)).toBe(true);
    expect(view.nodeTags).toBeDefined();
    expect(view.detail?.backdrop).toBeDefined();
  });
});
