/**
 * Fog-of-war map view + route-tap planning shared by the app shell and the
 * Storybook demos, so both consume exactly the same known-only subgraph.
 *
 * Pure functions over `GameState`; no React.
 */
import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import type { RouteEdge, StarNode } from '@/engine/mapTypes';
import { selectNodeInEditMode } from '@/engine/routeEngine';
import { getKnownUniverseSubgraph } from '@/engine/starMapDiscovery';

type KnownMapSource = Pick<
  GameState,
  'universeNodes' | 'universeEdges' | 'revealedNodeIds' | 'scannedSystemIds'
>;

export interface KnownMapView {
  readonly nodes: Record<string, StarNode>;
  readonly edges: RouteEdge[];
}

/**
 * Known-only map: unrevealed systems and hyperlanes never appear. Known systems
 * render as discovered; `isFrontier` marks known-but-unscanned systems whose
 * outgoing hyperlanes are still uncharted.
 */
export function buildKnownMapView(source: KnownMapSource): KnownMapView {
  const { knownNodes, knownEdges } = getKnownUniverseSubgraph(
    source.universeNodes,
    source.universeEdges,
    source.revealedNodeIds
  );
  const scanned = new Set(source.scannedSystemIds);
  return {
    nodes: Object.fromEntries(
      Object.entries(knownNodes).map(([id, node]) => [
        id,
        { ...node, isDiscovered: true, isFrontier: !scanned.has(id) },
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

function isPlainAppend(current: readonly string[], next: readonly string[], nodeId: string) {
  return (
    next.length === current.length + 1 &&
    next[next.length - 1] === nodeId &&
    current.every((id, i) => next[i] === id)
  );
}

const plotAction = (nodeId: string): GameAction => ({
  type: 'PLOT_ROUTE_NODE',
  payload: { nodeId },
});

/**
 * Plan the reducer actions for tapping `nodeId` in edit-route mode. Selection runs
 * on the known subgraph, so taps on (or routes through) unrevealed systems are
 * rejected with an error and no actions.
 */
export function planEditModeTap(state: GameState, nodeId: string): EditModeTapPlan {
  const { nodes, edges } = buildKnownMapView(state);
  const result = selectNodeInEditMode({
    currentLocationId: state.currentLocationId,
    activeRoute: state.activeRoute,
    tappedNodeId: nodeId,
    nodes,
    edges,
  });
  if (result.error) return { actions: [], error: result.error };
  if (result.activeRoute.length === 0) return { actions: [{ type: 'CLEAR_ROUTE' }], error: null };
  // Plain tail append → a single plot; tail pop / middle sever → rebuild the stop list.
  if (isPlainAppend(state.activeRoute, result.activeRoute, nodeId)) {
    return { actions: [plotAction(nodeId)], error: null };
  }
  return {
    actions: [{ type: 'CLEAR_ROUTE' }, ...result.activeRoute.map(plotAction)],
    error: null,
  };
}
