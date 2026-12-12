import { computeRouteSummary, findShortestPath } from '@/engine/routeEngine';
import { getKnownUniverseSubgraph } from '@/engine/starMapDiscovery';
import type { GameState } from '@/engine/gameStateMachine.types';

/** The cheapest charted trip from the ship's current system to one destination. */
export interface TripEstimate {
  /** Systems in order, starting at the current system. */
  readonly path: readonly string[];
  readonly energy: number;
  /** Real seconds of flight, the same figure the engine uses to price a contract deadline. */
  readonly seconds: number;
  readonly lightYears: number;
}

/** Trip per destination id; `null` when no charted route reaches it. */
export type TripTable = Readonly<Record<string, TripEstimate | null>>;

const TENTH = 10;

/** Slice of game state the trip table reads: charted map, ship position and energy. */
export type TripTableState = Pick<
  GameState,
  | 'universeNodes'
  | 'universeEdges'
  | 'revealedNodeIds'
  | 'scannedSystemIds'
  | 'probeChartedEdgeIds'
  | 'currentLocationId'
  | 'currentEnergy'
>;

/** Trips from the current system to each destination, over lanes the player has charted. */
export function tripTable(state: TripTableState, destinationIds: readonly string[]): TripTable {
  const { knownEdges } = getKnownUniverseSubgraph(
    state.universeNodes,
    state.universeEdges,
    state.revealedNodeIds,
    state.scannedSystemIds,
    state.probeChartedEdgeIds
  );
  const origin = state.currentLocationId;
  const entries = destinationIds.map((id): [string, TripEstimate | null] => {
    const path = findShortestPath(knownEdges, origin, id);
    if (!path) return [id, null];
    const summary = computeRouteSummary(
      state.universeNodes,
      state.universeEdges,
      origin,
      path.slice(1),
      state.currentEnergy
    );
    return [
      id,
      {
        path,
        energy: summary.totalEnergyCost,
        seconds: summary.totalDurationSeconds,
        lightYears: Math.round(summary.totalDistanceLY * TENTH) / TENTH,
      },
    ];
  });
  return Object.fromEntries(entries);
}
