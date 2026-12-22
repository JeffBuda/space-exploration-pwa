import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import {
  getEdgeTravelMetrics,
  getKnownUniverseSubgraph,
  revealAdjacentOnSystemScan,
} from '@/engine/starMapDiscovery';
import { knownMapOf } from './knownMap';

describe('knownMapOf', () => {
  it.each(['seed-alpha', 'seed-beta', 'seed-gamma'])(
    'matches getKnownUniverseSubgraph and getEdgeTravelMetrics for %s',
    (seed) => {
      const initial = createInitialGameState(seed);
      const expectedInitial = getKnownUniverseSubgraph(
        initial.universeNodes,
        initial.universeEdges,
        initial.revealedNodeIds,
        initial.scannedSystemIds,
        initial.probeChartedEdgeIds
      );
      expect(knownMapOf(initial)).toEqual({
        systems: Object.values(expectedInitial.knownNodes).map((n) => ({
          id: n.id,
          hasSpaceport: n.hasSpaceport,
        })),
        lanes: expectedInitial.knownEdges.map((e) => {
          const metrics = getEdgeTravelMetrics(e.distanceLY);
          return {
            id: e.id,
            sourceId: e.sourceId,
            targetId: e.targetId,
            energyCost: metrics.energyCost,
            durationSeconds: metrics.durationSeconds,
            pirated: false,
          };
        }),
      });

      const neighbor = initial.revealedNodeIds.find((id) => id !== 'sol');
      if (!neighbor) return;
      const scanned = revealAdjacentOnSystemScan(
        initial.universeNodes,
        initial.revealedNodeIds,
        initial.scannedSystemIds,
        neighbor,
        initial.universeEdges
      );
      const probeEdge = initial.universeEdges.find(
        (e) =>
          !expectedInitial.knownEdges.some((ke) => ke.id === e.id) &&
          scanned.revealedNodeIds.includes(e.sourceId) &&
          scanned.revealedNodeIds.includes(e.targetId)
      );
      const expanded = {
        ...initial,
        universeNodes: scanned.universeNodes,
        revealedNodeIds: scanned.revealedNodeIds,
        scannedSystemIds: scanned.scannedSystemIds,
        probeChartedEdgeIds: probeEdge ? [probeEdge.id] : [],
      };
      const expectedExpanded = getKnownUniverseSubgraph(
        expanded.universeNodes,
        expanded.universeEdges,
        expanded.revealedNodeIds,
        expanded.scannedSystemIds,
        expanded.probeChartedEdgeIds
      );
      expect(knownMapOf(expanded)).toEqual({
        systems: Object.values(expectedExpanded.knownNodes).map((n) => ({
          id: n.id,
          hasSpaceport: n.hasSpaceport,
        })),
        lanes: expectedExpanded.knownEdges.map((e) => {
          const metrics = getEdgeTravelMetrics(e.distanceLY);
          return {
            id: e.id,
            sourceId: e.sourceId,
            targetId: e.targetId,
            energyCost: metrics.energyCost,
            durationSeconds: metrics.durationSeconds,
            pirated: false,
          };
        }),
      });
    }
  );
});
