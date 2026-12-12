import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import { computeRouteSummary, findShortestPath } from '@/engine/routeEngine';
import { getDirectNeighborIds } from '@/engine/starMapDiscovery';
import { buildKnownMapView, planEditModeTap } from '@/lib/knownMap';
import { gameReducer } from '@/game/gameReducer';
import { winAmbush } from '@/test/pirateHelpers';

/**
 * Pure scenario builders for the Star Map stories. Every state is produced by the
 * REAL reducer (plot → engage → tick → scan), so stories can never drift from the
 * rules the app plays by.
 */

/** Apply `actions` to `state` in order. */
export const run = (state: GameState, ...actions: readonly GameAction[]): GameState =>
  actions.reduce((next, action) => gameReducer(next, action), state);

/**
 * Plot a multi-hop route to `targetId` the way a player would: one tap per hop
 * along the lowest-energy known path, each tap continuing from the previous tail.
 * Returns `state` unchanged when no known path exists.
 */
export function plotPathTo(state: GameState, targetId: string): GameState {
  const { edges } = buildKnownMapView(state);
  const path = findShortestPath(edges, state.currentLocationId, targetId) ?? [];
  return path
    .slice(1)
    .reduce<GameState>((s, id) => run(s, ...planEditModeTap(s, id).actions), state);
}

/** Plot `nodeId`, engage the first leg, and complete the hop instantly. */
export function hopTo(state: GameState, nodeId: string): GameState {
  const planned = planEditModeTap(state, nodeId).actions.reduce(
    (next, action) => gameReducer(next, action),
    state
  );
  const { nodes, edges } = buildKnownMapView(planned);
  const leg = computeRouteSummary(
    nodes,
    edges,
    planned.currentLocationId,
    planned.activeRoute,
    planned.currentEnergy
  ).legs[0];
  if (!leg) return state;
  const tick: GameAction = {
    type: 'TICK',
    payload: { deltaMs: 0, deltaSeconds: leg.durationSeconds + 1 },
  };
  const underway = run(
    planned,
    {
      type: 'ENGAGE_WARP',
      payload: { firstLegEnergyCost: leg.energyCost, firstLegSeconds: leg.durationSeconds },
    },
    tick
  );
  // A pirated lane ambushes first: evade, then finish the hop.
  return underway.gamePhase === 'MINIGAME' ? run(winAmbush(underway), tick) : underway;
}

const distanceFromSol = (state: GameState, id: string): number => {
  const node = state.universeNodes[id];
  return node ? Math.hypot(node.x, node.y) : 0;
};

/** Number of `id`'s hyperlane neighbors the player has not discovered yet. */
function hiddenNeighborCount(state: GameState, id: string): number {
  const known = new Set(state.revealedNodeIds);
  return getDirectNeighborIds(id, state.universeEdges).filter((n) => !known.has(n)).length;
}

/**
 * The known, unscanned neighbor of the current system that pushes furthest from Sol,
 * preferring systems that still have undiscovered neighbors (a real frontier).
 */
export function nextOutwardSystem(state: GameState): string | undefined {
  const known = new Set(state.revealedNodeIds);
  const unscanned = getDirectNeighborIds(state.currentLocationId, state.universeEdges).filter(
    (id) => known.has(id) && !state.scannedSystemIds.includes(id)
  );
  const frontier = unscanned.filter((id) => hiddenNeighborCount(state, id) > 0);
  const pool = frontier.length > 0 ? frontier : unscanned;
  return pool.reduce<string | undefined>(
    (best, id) =>
      best === undefined || distanceFromSol(state, id) > distanceFromSol(state, best) ? id : best,
    undefined
  );
}

/** Hop to the next system outward from Sol WITHOUT scanning it (arrive at the edge). */
export function arriveOutward(state: GameState): GameState {
  const next = nextOutwardSystem(state);
  return next === undefined ? state : hopTo(state, next);
}

/**
 * Explore `systems` systems in one direction: hop to the furthest-out known system,
 * scan it, repeat. Ends scanned, standing at the tip of the explored corridor.
 */
export function exploreOutward(start: GameState, systems: number): GameState {
  return Array.from({ length: systems }).reduce<GameState>(
    (state) => run(arriveOutward(state), { type: 'SCAN_CURRENT_SYSTEM' }),
    start
  );
}

/** Ids that became known between two snapshots (e.g. before and after a scan). */
export function newlyKnownIds(before: GameState, after: GameState): readonly string[] {
  const knownBefore = new Set(before.revealedNodeIds);
  return after.revealedNodeIds.filter((id) => !knownBefore.has(id));
}
