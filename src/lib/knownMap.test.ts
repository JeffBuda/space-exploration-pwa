import { describe, expect, it } from 'vitest';
import { deepFreeze } from '@/test/deepFreeze';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import { getDirectNeighborIds } from '@/engine/starMapDiscovery';
import { buildKnownMapView, planEditModeTap } from './knownMap';
import { gameReducer } from '@/game/gameReducer';

const start = (): GameState =>
  deepFreeze({
    ...createInitialGameState('known-map-seed'),
    gamePhase: 'STAR_SYSTEM_HUB' as const,
  });

const applyPlan = (state: GameState, nodeId: string): GameState =>
  planEditModeTap(state, nodeId).actions.reduce(gameReducer, state);

describe('buildKnownMapView', () => {
  it('exposes only revealed systems and marks unscanned ones as frontier', () => {
    const state = start();
    const { nodes, edges } = buildKnownMapView(state);
    expect(Object.keys(nodes).sort()).toEqual([...state.revealedNodeIds].sort());
    expect(nodes.sol.isFrontier).toBe(false);
    for (const id of getDirectNeighborIds('sol', state.universeEdges)) {
      expect(nodes[id].isFrontier).toBe(true);
      expect(nodes[id].isDiscovered).toBe(true);
    }
    const known = new Set(state.revealedNodeIds);
    for (const e of edges) expect(known.has(e.sourceId) && known.has(e.targetId)).toBe(true);
  });

  it('un-marks a system as frontier once it is scanned', () => {
    const state = start();
    const target = getDirectNeighborIds('sol', state.universeEdges)[0];
    const scanned = gameReducer(state, {
      type: 'CHART_FRONTIER_EDGE',
      payload: { frontierNodeId: target },
    });
    expect(buildKnownMapView(scanned).nodes[target].isFrontier).toBe(false);
  });
});

describe('planEditModeTap', () => {
  it('plots a known neighbor, then pops it on a second tap', () => {
    const state = start();
    const target = getDirectNeighborIds('sol', state.universeEdges)[0];
    const plotted = applyPlan(state, target);
    expect(plotted.activeRoute).toEqual([target]);
    expect(applyPlan(plotted, target).activeRoute).toEqual([]);
  });

  it('clears the route when the current system is tapped', () => {
    const state = start();
    const target = getDirectNeighborIds('sol', state.universeEdges)[0];
    const plotted = applyPlan(state, target);
    const plan = planEditModeTap(plotted, 'sol');
    expect(plan.error).toBeNull();
    expect(plan.actions.reduce(gameReducer, plotted).activeRoute).toEqual([]);
  });

  it('rejects a known but non-adjacent system with a hint and no actions', () => {
    const state = start();
    const first = getDirectNeighborIds('sol', state.universeEdges)[0];
    const charted = gameReducer(state, {
      type: 'CHART_FRONTIER_EDGE',
      payload: { frontierNodeId: first },
    });
    const far = getDirectNeighborIds(first, state.universeEdges).find(
      (id) => id !== 'sol' && !state.revealedNodeIds.includes(id)
    );
    const plan = planEditModeTap(charted, far ?? '');
    expect(plan.actions).toEqual([]);
    expect(plan.error).toMatch(/No direct charted hyperlane/);
  });

  it('rejects an unrevealed system with an error and no actions', () => {
    const state = start();
    const hidden = Object.keys(state.universeNodes).find(
      (id) => !state.revealedNodeIds.includes(id)
    );
    const plan = planEditModeTap(state, hidden ?? '');
    expect(plan.actions).toEqual([]);
    expect(plan.error).not.toBeNull();
  });
});

describe('planEditModeTap with autoRoute', () => {
  const scanned = () => {
    const state = start();
    const first = getDirectNeighborIds('sol', state.universeEdges)[0];
    const charted = gameReducer(state, {
      type: 'CHART_FRONTIER_EDGE',
      payload: { frontierNodeId: first },
    });
    const far = getDirectNeighborIds(first, state.universeEdges).find(
      (id) => id !== 'sol' && !state.revealedNodeIds.includes(id)
    );
    return { charted, first, far: far ?? '' };
  };
  const plot = (state: GameState, nodeId: string): GameState =>
    planEditModeTap(state, nodeId, { autoRoute: true }).actions.reduce(gameReducer, state);

  it('charts every hop to a known star that is not next to the ship', () => {
    const { charted, first, far } = scanned();
    const plan = planEditModeTap(charted, far, { autoRoute: true });
    expect(plan.error).toBeNull();
    expect(plot(charted, far).activeRoute).toEqual([first, far]);
  });

  it('extends the course from its end instead of replacing it', () => {
    const { charted, first, far } = scanned();
    const started = plot(charted, first);
    expect(started.activeRoute).toEqual([first]);
    expect(plot(started, far).activeRoute).toEqual([first, far]);
  });

  it('replaces the course from the ship when the way on would double back over it', () => {
    const { charted, first } = scanned();
    const sideways = getDirectNeighborIds('sol', charted.universeEdges).find(
      (id) =>
        id !== first &&
        charted.revealedNodeIds.includes(id) &&
        !getDirectNeighborIds(first, charted.universeEdges).includes(id)
    );
    const started = plot(charted, first);
    const redirected = plot(started, sideways ?? '');
    expect(redirected.activeRoute).toEqual([sideways]);
  });

  it('keeps the plain tap rules for a neighbour and still rejects an unrevealed system', () => {
    const { charted, first } = scanned();
    expect(planEditModeTap(charted, first, { autoRoute: true }).actions).toEqual([
      { type: 'TAP_ROUTE_NODE', payload: { nodeId: first } },
    ]);
    const hidden = Object.keys(charted.universeNodes).find(
      (id) => !charted.revealedNodeIds.includes(id)
    );
    const plan = planEditModeTap(charted, hidden ?? '', { autoRoute: true });
    expect(plan.actions).toEqual([]);
    expect(plan.error).toMatch(/No charted route/);
  });
});
