/**
 * Fog-of-war map view + route-tap planning shared by the app shell and the
 * Storybook demos, so both consume exactly the same known-only subgraph.
 *
 * Pure functions over `GameState`; no React.
 */
import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import type { RouteEdge, StarNode } from '@/engine/mapTypes';
import { currentDestinationId, routeAnchorId, selectNodeInEditMode } from '@/engine/routeEngine';
import { lookup } from '@/lib/records';
import { getKnownUniverseSubgraph } from '@/engine/starMapDiscovery';

type KnownMapSource = Pick<
  GameState,
  | 'universeNodes'
  | 'universeEdges'
  | 'revealedNodeIds'
  | 'scannedSystemIds'
  | 'probeChartedEdgeIds'
  | 'currentLocationId'
>;

export interface KnownMapView {
  readonly nodes: Record<string, StarNode>;
  readonly edges: RouteEdge[];
}

/**
 * Known-only map: unrevealed systems and hyperlanes never appear (a hyperlane is
 * charted only once one endpoint is scanned). Known systems render as discovered;
 * `isFrontier` marks known systems that have been neither visited nor scanned, so
 * the current and scanned systems are never frontier.
 */
export function buildKnownMapView(source: KnownMapSource): KnownMapView {
  const { knownNodes, knownEdges } = getKnownUniverseSubgraph(
    source.universeNodes,
    source.universeEdges,
    source.revealedNodeIds,
    source.scannedSystemIds,
    source.probeChartedEdgeIds
  );
  const scanned = new Set(source.scannedSystemIds);
  return {
    nodes: Object.fromEntries(
      Object.entries(knownNodes).map(([id, node]) => [
        id,
        {
          ...node,
          isDiscovered: true,
          isFrontier: node.isFrontier && !scanned.has(id) && id !== source.currentLocationId,
        },
      ])
    ),
    edges: [...knownEdges],
  };
}

export interface EditModeTapPlan {
  /** Reducer actions that realize the tap (empty when rejected). */
  readonly actions: readonly GameAction[];
  readonly error: string | null;
}

/**
 * Plan the reducer actions for tapping `nodeId` in edit-route mode. The reducer's
 * `TAP_ROUTE_NODE` owns every rule (anchoring, tail adjacency, truncation); this
 * only asks the same engine function for the user-facing hint when a tap would be
 * rejected, so callers can show it. Rejected taps produce no actions.
 */
export function planEditModeTap(state: GameState, nodeId: string): EditModeTapPlan {
  const { nodes, edges } = buildKnownMapView(state);
  if (nodeId === currentDestinationId(state)) {
    const name = lookup(nodes, nodeId)?.name ?? nodeId;
    return { actions: [], error: `${name} is your destination and stays locked until you arrive.` };
  }
  const result = selectNodeInEditMode({
    currentLocationId: routeAnchorId(state),
    activeRoute: state.activeRoute,
    tappedNodeId: nodeId,
    nodes,
    edges,
  });
  if (result.error) return { actions: [], error: result.error };
  return { actions: [{ type: 'TAP_ROUTE_NODE', payload: { nodeId } }], error: null };
}
