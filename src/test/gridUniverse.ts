import type { RouteEdge, StarNode } from '@/engine/mapTypes';
import { testEdge, testNode } from './hackBotFixtures';

/** Light years between neighbouring systems of the grid. */
const GRID_SPACING_LY = 6;

export interface GridUniverse {
  readonly universeNodes: Readonly<Record<string, StarNode>>;
  readonly universeEdges: readonly RouteEdge[];
}

function nodeId(row: number, col: number): string {
  return `grid-${String(row)}-${String(col)}`;
}

/** A `cols` by `rows` map where every system is a Spaceport and each one has a lane to the next and the one below. */
export function gridUniverse(cols: number, rows: number): GridUniverse {
  const cells = Array.from({ length: rows }, (_, row) =>
    Array.from({ length: cols }, (_, col) => ({ row, col }))
  ).flat();
  const nodes = cells.map(({ row, col }) =>
    testNode(
      nodeId(row, col),
      `Grid ${String(row)}-${String(col)}`,
      col * GRID_SPACING_LY,
      row * GRID_SPACING_LY
    )
  );
  const edges = cells.flatMap(({ row, col }): RouteEdge[] => [
    ...(col > 0 ? [testEdge(nodeId(row, col - 1), nodeId(row, col), GRID_SPACING_LY)] : []),
    ...(row > 0 ? [testEdge(nodeId(row - 1, col), nodeId(row, col), GRID_SPACING_LY)] : []),
  ]);
  return {
    universeNodes: Object.fromEntries(nodes.map((node) => [node.id, node])),
    universeEdges: edges,
  };
}
