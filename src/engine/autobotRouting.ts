/**
 * The known chart AutoBot may travel on: the fog-of-war subgraph, its lanes minus the ones known
 * to be pirated, and the cheapest safe stop list to a target with every leg inside the reserve
 * budget. Shared with the planner so it never routes through a lane the player has not earned.
 * Pure.
 */
import type { GameState } from './gameStateMachine.types';
import type { RouteEdge, StarNode } from './mapTypes';
import { findShortestPath } from './routeEngine';
import { getEdgeTravelMetrics, getKnownUniverseSubgraph } from './starMapDiscovery';

export interface KnownGraph {
  readonly nodes: Readonly<Record<string, StarNode>>;
  readonly edges: readonly RouteEdge[];
  /** The known lanes minus the ones known to be pirated. */
  readonly safeEdges: readonly RouteEdge[];
}

export function knownGraphOf(state: Readonly<GameState>): KnownGraph {
  const { knownNodes, knownEdges } = getKnownUniverseSubgraph(
    state.universeNodes,
    state.universeEdges,
    state.revealedNodeIds,
    state.scannedSystemIds,
    state.probeChartedEdgeIds
  );
  return {
    nodes: knownNodes,
    edges: knownEdges,
    safeEdges: knownEdges.filter((edge) => !state.knownPirateEdgeIds.includes(edge.id)),
  };
}

export type RouteOption =
  | {
      readonly kind: 'OK';
      readonly target: string;
      readonly stops: readonly string[];
      readonly energy: number;
    }
  | { readonly kind: 'BLOCKED' }
  | { readonly kind: 'UNREACHABLE' };

function legEnergy(edges: readonly RouteEdge[], fromId: string, toId: string): number {
  const edge = edges.find(
    (candidate) =>
      (candidate.sourceId === fromId && candidate.targetId === toId) ||
      (candidate.sourceId === toId && candidate.targetId === fromId)
  );
  return edge === undefined ? Infinity : getEdgeTravelMetrics(edge.distanceLY).energyCost;
}

/** The cheapest safe stop list to `target`, with every leg within what the tank can hold above the reserve. */
export function routeTo(
  state: Readonly<GameState>,
  graph: KnownGraph,
  target: string
): RouteOption {
  const here = state.currentLocationId;
  if (findShortestPath(graph.edges, here, target) === null) return { kind: 'UNREACHABLE' };
  const path = findShortestPath(graph.safeEdges, here, target);
  if (path === null || path.length < 2) return { kind: 'BLOCKED' };
  const budget = state.maxEnergy - state.autobot.orders.minEnergyReserve;
  const costs = path.slice(1).map((id, index) => legEnergy(graph.safeEdges, path[index], id));
  if (costs.some((cost) => cost > budget)) return { kind: 'BLOCKED' };
  return {
    kind: 'OK',
    target,
    stops: path.slice(1),
    energy: costs.reduce((sum, cost) => sum + cost, 0),
  };
}
