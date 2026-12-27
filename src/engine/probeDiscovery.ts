/**
 * What a Recon Probe learns on reaching a system:
 *  1. Charts the hyperlane + learns pirate/clear lane intel.
 *  2. Reveals the system and (when `scansSystems`) scans it to reveal 1–5 neighbors.
 *  3. Scans bodies in that system (strictly fog-safe: only the reached system's bodies).
 *  4. Catalogs Periodic Table elements on scanned bodies in that system into `discoveredElementIds`.
 *
 * Pure and copy-on-write (zero `let`, zero mutation).
 */
import { getElementBySymbol } from '@/lib/game';
import { lookup } from '@/lib/records';
import { learnProbeFlight } from './laneIntel';
import { revealAdjacentOnSystemScan, revealArrivedSystemOnly } from './starMapDiscovery';
import type { GameState } from './gameStateMachine.types';
import type { StarNode } from './mapTypes';
import type { ProbeArrival, ProbeSpec } from './probe.types';

export interface DiscoverySlice {
  readonly revealedNodeIds: readonly string[];
  readonly scannedSystemIds: readonly string[];
  readonly scannedBodyIds: readonly string[];
  readonly discoveredElementIds: readonly number[];
  readonly universeNodes: Readonly<Record<string, StarNode>>;
  readonly probeChartedEdgeIds: readonly string[];
  readonly knownPirateEdgeIds: readonly string[];
  readonly knownClearEdgeIds: readonly string[];
}

export interface ArrivalOutcome {
  readonly slice: DiscoverySlice;
  readonly bodiesScannedDelta: number;
  readonly elementsCatalogedDelta: number;
  /** Ids of the bodies this arrival scanned for the first time. */
  readonly newBodyIds: readonly string[];
  /** Atomic numbers this arrival cataloged for the first time. */
  readonly newElementIds: readonly number[];
}

function dedupeNumbers(ids: readonly number[]): readonly number[] {
  return Array.from(new Set(ids));
}

function scanSystemBodiesAndCatalog(
  world: Pick<GameState, 'universeBodies'>,
  slice: DiscoverySlice,
  nodeId: string,
  spec: Pick<ProbeSpec, 'scansBodies' | 'catalogsElements'>
): ArrivalOutcome {
  const bodies = lookup(world.universeBodies, nodeId) ?? [];
  const scannedSet = new Set(slice.scannedBodyIds);
  const newlyScannedIds = spec.scansBodies
    ? bodies.filter((body) => !scannedSet.has(body.id)).map((body) => body.id)
    : [];
  const scannedBodyIds =
    newlyScannedIds.length > 0
      ? [...slice.scannedBodyIds, ...newlyScannedIds]
      : slice.scannedBodyIds;
  const updatedScannedSet = newlyScannedIds.length > 0 ? new Set(scannedBodyIds) : scannedSet;

  const knownElements = new Set(slice.discoveredElementIds);
  const newlyCatalogedIds = spec.catalogsElements
    ? dedupeNumbers(
        bodies
          .filter((body) => updatedScannedSet.has(body.id))
          .flatMap((body) => body.minableElements)
          .map((symbol) => getElementBySymbol(symbol)?.atomicNumber)
          .filter((id): id is number => id !== undefined && !knownElements.has(id))
      )
    : [];
  const discoveredElementIds =
    newlyCatalogedIds.length > 0
      ? [...slice.discoveredElementIds, ...newlyCatalogedIds]
      : slice.discoveredElementIds;

  return {
    slice: { ...slice, scannedBodyIds, discoveredElementIds },
    bodiesScannedDelta: newlyScannedIds.length,
    elementsCatalogedDelta: newlyCatalogedIds.length,
    newBodyIds: newlyScannedIds,
    newElementIds: newlyCatalogedIds,
  };
}

/** Reveal and catalog what a probe learned at one reached system. */
export function applyArrival(
  world: Pick<GameState, 'universeEdges' | 'universeBodies'>,
  charted: DiscoverySlice,
  arrival: ProbeArrival,
  spec: Pick<ProbeSpec, 'scansSystems' | 'scansBodies' | 'catalogsElements'>
): ArrivalOutcome {
  const edge = world.universeEdges.find((candidate) => candidate.id === arrival.edgeId);
  const withIntel = edge ? { ...charted, ...learnProbeFlight(charted, edge) } : charted;
  const probeChartedEdgeIds = withIntel.probeChartedEdgeIds.includes(arrival.edgeId)
    ? withIntel.probeChartedEdgeIds
    : [...withIntel.probeChartedEdgeIds, arrival.edgeId];

  const afterSystem: DiscoverySlice = !spec.scansSystems
    ? {
        ...withIntel,
        revealedNodeIds: revealArrivedSystemOnly(withIntel.revealedNodeIds, arrival.nodeId),
        probeChartedEdgeIds,
      }
    : (() => {
        const scan = revealAdjacentOnSystemScan(
          withIntel.universeNodes,
          withIntel.revealedNodeIds,
          withIntel.scannedSystemIds,
          arrival.nodeId,
          world.universeEdges
        );
        return {
          ...withIntel,
          revealedNodeIds: scan.revealedNodeIds,
          scannedSystemIds: scan.scannedSystemIds,
          universeNodes: scan.universeNodes,
          probeChartedEdgeIds,
        };
      })();

  return scanSystemBodiesAndCatalog(world, afterSystem, arrival.nodeId, spec);
}
