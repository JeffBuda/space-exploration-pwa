import { lyToCanvasPx } from '@/engine/constants';
import type { StarNode } from '@/engine/mapTypes';
import type { MapPoint } from '@/lib/mapProjection';

/** A screen-space box a label wants to occupy. */
export interface LabelBox {
  readonly id: string;
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

const GAP_PX = 3;

function overlaps(a: LabelBox, b: LabelBox): boolean {
  return (
    a.x0 < b.x1 + GAP_PX && b.x0 < a.x1 + GAP_PX && a.y0 < b.y1 + GAP_PX && b.y0 < a.y1 + GAP_PX
  );
}

/** Ids of the boxes that fit: each box is kept only if it clears every higher-priority one kept. */
export function placeLabels(boxesByPriority: readonly LabelBox[]): ReadonlySet<string> {
  const kept: LabelBox[] = [];
  for (const box of boxesByPriority) {
    if (!kept.some((other) => overlaps(box, other))) kept.push(box);
  }
  return new Set(kept.map((box) => box.id));
}

/** Rough text width at the map's label size; the map has no text measuring in the engine. */
export function textWidthPx(text: string, charWidthPx: number): number {
  return text.length * charWidthPx;
}

/** Light-years from each star to its closest other star. A lone star maps to Infinity. */
export function nearestNeighbourLY(nodes: readonly StarNode[]): Readonly<Record<string, number>> {
  return Object.fromEntries(
    nodes.map((node) => [
      node.id,
      nodes.reduce(
        (best, other) =>
          other.id === node.id
            ? best
            : Math.min(best, Math.hypot(other.x - node.x, other.y - node.y)),
        Infinity
      ),
    ])
  );
}

/** The id of the point closest to `center`, or null when there are none. */
export function nearestToCenter(
  points: readonly { id: string; at: MapPoint }[],
  center: MapPoint
): string | null {
  let best: { id: string; distance: number } | null = null;
  for (const point of points) {
    const distance = Math.hypot(point.at.x - center.x, point.at.y - center.y);
    if (best === null || distance < best.distance) best = { id: point.id, distance };
  }
  return best?.id ?? null;
}

/** A star's canvas-px position, the unit the projection takes. */
export function canvasPointOf(node: Pick<StarNode, 'x' | 'y'>): MapPoint {
  return { x: lyToCanvasPx(node.x), y: lyToCanvasPx(node.y) };
}
