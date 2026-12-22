import { GAME_CONSTANTS } from '@/engine/constants';
import type { RouteEdge, StarNode } from '@/engine/mapTypes';
import type { ReadonlyDeep } from '../host/plannedAction';
import type { KnownLane, KnownMap, KnownSystem } from '../queries/knownMap';
import type { RunnerGameState } from './state';

function edgeMetrics(distanceLY: number): {
  readonly energyCost: number;
  readonly durationSeconds: number;
} {
  const minutes = Math.max(1, Math.round((distanceLY * GAME_CONSTANTS.SECONDS_PER_LY) / 60));
  return {
    energyCost: Math.ceil(distanceLY * GAME_CONSTANTS.ENERGY_PER_LY),
    durationSeconds: minutes * 60,
  };
}

function toKnownLane(edge: ReadonlyDeep<RouteEdge>, pirated: boolean): KnownLane {
  const { energyCost, durationSeconds } = edgeMetrics(edge.distanceLY);
  return {
    id: edge.id,
    sourceId: edge.sourceId,
    targetId: edge.targetId,
    energyCost,
    durationSeconds,
    pirated,
  };
}

/**
 * Build the fog-of-war subgraph and travel costs strictly from `GameState` and `GAME_CONSTANTS`,
 * matching `getKnownUniverseSubgraph` and `getEdgeTravelMetrics` without importing engine map logic.
 */
export function knownMapOf(state: RunnerGameState): KnownMap {
  const revealed = new Set(state.revealedNodeIds);
  const scanned = new Set(state.scannedSystemIds);
  const probeCharted = new Set(state.probeChartedEdgeIds);
  const piratedEdges = new Set(state.knownPirateEdgeIds);
  const systems: readonly KnownSystem[] = Object.entries(state.universeNodes).flatMap(
    (entry: readonly [string, ReadonlyDeep<StarNode>]): readonly KnownSystem[] =>
      revealed.has(entry[0]) ? [{ id: entry[1].id, hasSpaceport: entry[1].hasSpaceport }] : []
  );
  const lanes: readonly KnownLane[] = state.universeEdges
    .filter(
      (edge) =>
        revealed.has(edge.sourceId) &&
        revealed.has(edge.targetId) &&
        (scanned.has(edge.sourceId) || scanned.has(edge.targetId) || probeCharted.has(edge.id))
    )
    .map((edge) => toKnownLane(edge, piratedEdges.has(edge.id)));
  return { systems, lanes };
}
