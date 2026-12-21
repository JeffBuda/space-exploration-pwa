import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import { computeRouteSummary, routeAnchorId } from '@/engine/routeEngine';
import { buildKnownMapView } from '@/lib/knownMap';

/**
 * The first leg of the plotted route exactly as the Star Map shows it
 * (`computeRouteSummary` over the known map), or undefined when no leg can be flown.
 */
export function uiFirstLeg(state: GameState) {
  const { nodes, edges } = buildKnownMapView(state);
  return computeRouteSummary(
    nodes,
    edges,
    routeAnchorId(state),
    state.activeRoute,
    state.currentEnergy
  ).legs.at(0);
}

/** The `ENGAGE_WARP` payload the Begin Transit button sends for this state. */
export function uiWarpAction(state: GameState): Extract<GameAction, { type: 'ENGAGE_WARP' }> {
  const leg = uiFirstLeg(state);
  if (!leg) throw new Error('uiWarpAction: the plotted route has no first leg');
  return {
    type: 'ENGAGE_WARP',
    payload: { firstLegEnergyCost: leg.energyCost, firstLegSeconds: leg.durationSeconds },
  };
}

/** A `TICK` of exactly `seconds`, in the shape the tick loop sends. */
export function tickFor(seconds: number): GameAction {
  return { type: 'TICK', payload: { deltaMs: seconds * 1000, deltaSeconds: seconds } };
}
