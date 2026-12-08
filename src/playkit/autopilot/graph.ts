import type { RouteEdge } from '@/engine/mapTypes';
import { getEdgeTravelMetrics } from '@/engine/starMapDiscovery';
import type { PathTable, TourStop } from './types';

function buildAdjacency(edges: readonly RouteEdge[]): Map<string, { to: string; cost: number }[]> {
  const adjacency = new Map<string, { to: string; cost: number }[]>();
  const link = (from: string, to: string, cost: number): void => {
    adjacency.set(from, [...(adjacency.get(from) ?? []), { to, cost }]);
  };
  for (const edge of edges) {
    const cost = getEdgeTravelMetrics(edge.distanceLY).energyCost;
    link(edge.sourceId, edge.targetId, cost);
    link(edge.targetId, edge.sourceId, cost);
  }
  return adjacency;
}

function nearestOpenNode(dist: Map<string, number>, done: ReadonlySet<string>): string | null {
  let best: string | null = null;
  for (const [id, d] of dist) {
    if (done.has(id)) continue;
    best ??= id;
    const bestDist = dist.get(best) ?? Infinity;
    if (d < bestDist || (d === bestDist && id < best)) best = id;
  }
  return best;
}

/** Energy-cost Dijkstra over the known subgraph (at most about 54 nodes). */
export function shortestPaths(edges: readonly RouteEdge[], source: string): PathTable {
  const adjacency = buildAdjacency(edges);
  const dist = new Map<string, number>([[source, 0]]);
  const prev = new Map<string, string>();
  const done = new Set<string>();
  for (let cur = nearestOpenNode(dist, done); cur !== null; cur = nearestOpenNode(dist, done)) {
    done.add(cur);
    const base = dist.get(cur) ?? 0;
    for (const { to, cost } of adjacency.get(cur) ?? []) {
      if (done.has(to) || (dist.get(to) ?? Infinity) <= base + cost) continue;
      dist.set(to, base + cost);
      prev.set(to, cur);
    }
  }
  return { dist, prev };
}

/** Stops from (excluding) `source` to (including) `target`. */
export function pathTo(table: PathTable, source: string, target: string): string[] {
  let stops: string[] = [];
  for (let cursor = target; cursor !== source;) {
    stops = [cursor, ...stops];
    const parent = table.prev.get(cursor);
    if (parent === undefined) throw new Error(`No known path ${source} → ${target}`);
    cursor = parent;
  }
  return stops;
}

export function nearestStop(table: PathTable, pending: readonly TourStop[]): TourStop {
  const rank = (s: TourStop): number => table.dist.get(s.id) ?? Infinity;
  return pending.reduce((best, stop) => {
    const delta = rank(stop) - rank(best) || stop.deadline - best.deadline;
    return delta < 0 ? stop : best;
  });
}
