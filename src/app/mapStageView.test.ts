import { describe, expect, it } from 'vitest';
import type { GameState } from '@/engine/gameStateMachine';
import type { RouteEdge, RouteSummary, StarNode } from '@/engine/mapTypes';
import { jobBoard } from '@/test/gameFixtures';
import { buildMapStageData } from './mapStageView';

const nodes: Record<string, StarNode> = jobBoard.universeNodes;
const edges: RouteEdge[] = [...jobBoard.universeEdges];
const NO_COURSE: RouteSummary = {
  legs: [],
  totalDistanceLY: 0,
  totalEnergyCost: 0,
  totalDurationSeconds: 0,
  canAfford: true,
  energyShortfall: 0,
};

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

describe('buildMapStageData', () => {
  it('passes the map graph and anchors the course on the hop destination', () => {
    const state = inTransit();
    const view = buildMapStageData(state, nodes, edges, NO_COURSE);
    expect(view.nodes).toBe(nodes);
    expect(view.edges).toBe(edges);
    expect(view.currentLocationId).toBe(state.currentLocationId);
    expect(view.routeAnchorId).toBe(edges[0].targetId);
    expect(view.anchorNode.id).toBe(edges[0].targetId);
    expect(view.activeRoute).toEqual([edges[0].targetId]);
  });

  it('puts the ship mid-lane at the hop progress', () => {
    const view = buildMapStageData(inTransit(), nodes, edges, NO_COURSE);
    expect(view.activeTransit).toMatchObject({
      fromNodeId: edges[0].sourceId,
      toNodeId: edges[0].targetId,
    });
    expect(view.activeTransit?.progressRatio).toBeCloseTo(0.5, 5);
  });

  it('carries the pirate lanes, node tags and zoom detail of the map', () => {
    const view = buildMapStageData(inTransit(), nodes, edges, NO_COURSE);
    expect(Array.isArray(view.piratedEdgeIds)).toBe(true);
    expect(view.nodeTags).toBeDefined();
    expect(view.nodeBadges).toBeDefined();
    expect(view.detail?.backdrop).toBeDefined();
  });

  it('has no route peek until a course is planned, and falls back to the universe node', () => {
    const state = { ...jobBoard, gamePhase: 'STAR_SYSTEM_HUB' as const };
    const view = buildMapStageData(state, {}, [], NO_COURSE);
    expect(view.routeSheet).toBeNull();
    expect(view.anchorNode.id).toBe(state.currentLocationId);
    expect(view.anchorNode.name).toBe(state.universeNodes[state.currentLocationId]?.name);
  });

  it('names an anchor nobody knows by its id', () => {
    const state = { ...jobBoard, currentLocationId: 'nowhere', universeNodes: {} };
    const view = buildMapStageData(state, {}, [], NO_COURSE);
    expect(view.anchorNode).toMatchObject({ id: 'nowhere', name: 'nowhere' });
  });
});
