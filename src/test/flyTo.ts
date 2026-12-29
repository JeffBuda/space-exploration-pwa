import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import { getEdgeTravelMetrics } from '@/engine/starMapDiscovery';
import { gameReducer } from '@/game/gameReducer';
import { winAmbush } from './pirateHelpers';

const run = (state: GameState, ...actions: readonly GameAction[]): GameState =>
  actions.reduce((current, action) => gameReducer(current, action), state);

/** Plot one adjacent known system, engage, and tick the hop to completion. */
export function hopTo(state: GameState, nodeId: string): GameState {
  const hopEdge = state.universeEdges.find(
    (e) =>
      (e.sourceId === state.currentLocationId && e.targetId === nodeId) ||
      (e.targetId === state.currentLocationId && e.sourceId === nodeId)
  );
  if (!hopEdge) throw new Error(`test setup: no hyperlane to ${nodeId}`);
  const metrics = getEdgeTravelMetrics(hopEdge.distanceLY);
  const tick: GameAction = {
    type: 'TICK',
    payload: { deltaMs: 0, deltaSeconds: metrics.durationSeconds + 1 },
  };
  const underway = run(
    state,
    { type: 'PLOT_ROUTE_NODE', payload: { nodeId } },
    {
      type: 'ENGAGE_WARP',
      payload: { firstLegEnergyCost: metrics.energyCost, firstLegSeconds: metrics.durationSeconds },
    },
    tick
  );
  // A pirated lane ambushes first: evade, then finish the hop.
  return underway.gamePhase === 'MINIGAME' ? run(winAmbush(underway), tick) : underway;
}

/**
 * Fly to the adjacent system `nodeId`, scan it from inside, and fly back: its lanes are charted
 * and the ship is where it began. A system is only ever scanned from inside it.
 */
export function scanNeighbourAndReturn(state: GameState, nodeId: string): GameState {
  const scanned = run(hopTo(state, nodeId), { type: 'SCAN_CURRENT_SYSTEM' });
  return hopTo(scanned, state.currentLocationId);
}
