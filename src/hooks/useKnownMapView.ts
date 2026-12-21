import { useMemo } from 'react';
import type { GameState } from '@/engine/gameStateMachine.types';
import { buildKnownMapView, type KnownMapView } from '@/lib/knownMap';

/** Fog of war: only the known subgraph reaches the map and pathfinding. */
export function useKnownMapView(state: GameState): KnownMapView {
  const {
    universeNodes,
    universeEdges,
    revealedNodeIds,
    scannedSystemIds,
    probeChartedEdgeIds,
    currentLocationId,
  } = state;
  return useMemo(
    () =>
      buildKnownMapView({
        universeNodes,
        universeEdges,
        revealedNodeIds,
        scannedSystemIds,
        probeChartedEdgeIds,
        currentLocationId,
      }),
    [
      universeNodes,
      universeEdges,
      revealedNodeIds,
      scannedSystemIds,
      probeChartedEdgeIds,
      currentLocationId,
    ]
  );
}
