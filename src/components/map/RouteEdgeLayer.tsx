import { GAME_CONSTANTS } from '@/engine/constants';
import type { RouteEdge, StarNode } from '@/engine/mapTypes';
import { RouteEdge as RouteEdgeView } from './RouteEdge';

export interface RouteEdgeLayerProps {
  edges: RouteEdge[];
  nodes: Record<string, StarNode>;
  /** Ordered chain of node ids [origin, stop1, stop2, ...]. Only consecutive
   *  pairs in this chain render as active hyperlanes. */
  anchoredChain: string[];
  showLabels: boolean;
}

interface EdgeRenderState {
  edge: RouteEdge;
  isActive: boolean;
  hopNumber: number;
  travelMinutes: number;
}

/** Build a set of consecutive (undirected) node-id pairs from the anchored chain,
 *  plus a map from edge id to its 1-based hop number. */
function buildActiveEdgeInfo(
  anchoredChain: string[],
  edges: RouteEdge[]
): { active: Set<string>; hopByEdgeId: Map<string, number> } {
  const active = new Set<string>();
  const hopByEdgeId = new Map<string, number>();
  for (let i = 0; i < anchoredChain.length - 1; i++) {
    const a = anchoredChain[i];
    const b = anchoredChain[i + 1];
    active.add(`${a}--${b}`);
    active.add(`${b}--${a}`);
    for (const edge of edges) {
      if (
        (edge.sourceId === a && edge.targetId === b) ||
        (edge.sourceId === b && edge.targetId === a)
      ) {
        hopByEdgeId.set(edge.id, i + 1);
      }
    }
  }
  return { active, hopByEdgeId };
}

/** Compute the per-edge display state from the anchored chain. */
function resolveEdgeState(edge: RouteEdge, active: Set<string>): EdgeRenderState | null {
  const isActive = active.has(`${edge.sourceId}--${edge.targetId}`);

  const travelMinutes = Math.max(
    1,
    Math.round((edge.distanceLY * GAME_CONSTANTS.SECONDS_PER_LY) / 60)
  );

  return { edge, isActive, hopNumber: 0, travelMinutes };
}

export function RouteEdgeLayer({ edges, nodes, anchoredChain, showLabels }: RouteEdgeLayerProps) {
  const { active, hopByEdgeId } = buildActiveEdgeInfo(anchoredChain, edges);

  return (
    <>
      {edges.map((edge) => {
        const state = resolveEdgeState(edge, active);
        if (!state) return null;
        return (
          <RouteEdgeView
            key={state.edge.id}
            edge={state.edge}
            nodes={nodes}
            isActive={state.isActive}
            hopNumber={hopByEdgeId.get(state.edge.id) ?? 0}
            travelMinutes={state.travelMinutes}
            showLabels={showLabels}
          />
        );
      })}
    </>
  );
}
