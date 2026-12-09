import { laneRisk } from '@/engine/laneIntel';
import type { GameState } from '@/engine/gameStateMachine.types';
import type { RouteEdge } from '@/engine/mapTypes';

/** Ids of the visible lanes the player knows are pirated; never reads the seeded pirate flag. */
export function piratedLaneIds(
  state: Pick<GameState, 'knownPirateEdgeIds' | 'knownClearEdgeIds'>,
  edges: readonly RouteEdge[]
): readonly string[] {
  return edges.flatMap((edge) => (laneRisk(state, edge.id) === 'pirated' ? [edge.id] : []));
}
