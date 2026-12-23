import { findShortestPath } from '@/engine/routeEngine';
import type { RouteEdge } from '@/engine/mapTypes';
import type { MapFocusPath } from '@/lib/contractFocus';

function edgeBetween(edges: readonly RouteEdge[], a: string, b: string): RouteEdge | undefined {
  return edges.find(
    (e) => (e.sourceId === a && e.targetId === b) || (e.sourceId === b && e.targetId === a)
  );
}

/** Lane ids along `path`, in order; a hop with no known lane is skipped. */
export function pathLaneIds(edges: readonly RouteEdge[], path: readonly string[]): string[] {
  return path.slice(0, -1).flatMap((from, i) => {
    const edge = edgeBetween(edges, from, path[i + 1]);
    return edge ? [edge.id] : [];
  });
}

/**
 * The lowest-energy known path from `fromId` to `toId` for the map to highlight, or null when the
 * destination cannot be reached over charted lanes.
 */
export function buildFocusPath(
  edges: readonly RouteEdge[],
  fromId: string,
  toId: string
): MapFocusPath | null {
  const nodeIds = findShortestPath(edges, fromId, toId);
  return nodeIds ? { nodeIds, edgeIds: pathLaneIds(edges, nodeIds) } : null;
}
