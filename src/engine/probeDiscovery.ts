/** What a probe learns on reaching a system: map reveal, charted lanes and each lane's true risk. */
import { learnProbeFlight } from './laneIntel';
import { revealAdjacentOnSystemScan, revealArrivedSystemOnly } from './starMapDiscovery';
import type { GameState } from './gameStateMachine.types';
import type { StarNode } from './mapTypes';
import type { ProbeArrival } from './probe.types';

export interface DiscoverySlice {
  readonly revealedNodeIds: readonly string[];
  readonly scannedSystemIds: readonly string[];
  readonly universeNodes: Readonly<Record<string, StarNode>>;
  readonly probeChartedEdgeIds: readonly string[];
  readonly knownPirateEdgeIds: readonly string[];
  readonly knownClearEdgeIds: readonly string[];
}

/** Reveal what a probe learned at one reached system (a scanning tier also scans it). */
export function applyArrival(
  world: Pick<GameState, 'universeEdges'>,
  charted: DiscoverySlice,
  arrival: ProbeArrival,
  scansSystems: boolean
): DiscoverySlice {
  const edge = world.universeEdges.find((candidate) => candidate.id === arrival.edgeId);
  const slice = edge ? { ...charted, ...learnProbeFlight(charted, edge) } : charted;
  const probeChartedEdgeIds = slice.probeChartedEdgeIds.includes(arrival.edgeId)
    ? slice.probeChartedEdgeIds
    : [...slice.probeChartedEdgeIds, arrival.edgeId];
  if (!scansSystems) {
    return {
      ...slice,
      revealedNodeIds: revealArrivedSystemOnly(slice.revealedNodeIds, arrival.nodeId),
      probeChartedEdgeIds,
    };
  }
  const scan = revealAdjacentOnSystemScan(
    slice.universeNodes,
    slice.revealedNodeIds,
    slice.scannedSystemIds,
    arrival.nodeId,
    world.universeEdges
  );
  return {
    ...slice,
    revealedNodeIds: scan.revealedNodeIds,
    scannedSystemIds: scan.scannedSystemIds,
    universeNodes: scan.universeNodes,
    probeChartedEdgeIds,
  };
}
