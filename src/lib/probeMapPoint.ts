/**
 * Where a probe sits on the Star Map, in canvas px. Shared by the map's marker layer and by the
 * Probes tab's "show on map" jump, so both put the probe on the same spot.
 */
import { lyToCanvasPx } from '@/engine/constants';
import type { StarNode } from '@/engine/mapTypes';
import { lookup } from '@/lib/records';

export interface CanvasPoint {
  readonly x: number;
  readonly y: number;
}

/** The lane leg a probe is flying: where it left, where it is going, and how far along it is. */
export interface ProbeLegView {
  readonly fromNodeId: string;
  readonly toNodeId: string;
  /** 0 → just left `fromNodeId`, 1 → reached `toNodeId`. */
  readonly progressRatio: number;
}

/** The canvas point of a known star, or null when the map does not show it. */
export function systemCanvasPoint(
  nodes: Readonly<Record<string, StarNode>>,
  nodeId: string
): CanvasPoint | null {
  const node = lookup(nodes, nodeId);
  return node ? { x: lyToCanvasPx(node.x), y: lyToCanvasPx(node.y) } : null;
}

/**
 * A probe flies lanes the player may not have charted, so its position is only interpolated
 * along a lane whose ends are both on the map; otherwise it is pinned to the last system it
 * reached (the fog of war never leaks).
 */
export function probeCanvasPoint(
  leg: ProbeLegView,
  nodes: Readonly<Record<string, StarNode>>
): CanvasPoint | null {
  const from = lookup(nodes, leg.fromNodeId);
  if (!from) return null;
  const to = lookup(nodes, leg.toNodeId);
  const t = to ? leg.progressRatio : 0;
  return {
    x: lyToCanvasPx(from.x + ((to?.x ?? from.x) - from.x) * t),
    y: lyToCanvasPx(from.y + ((to?.y ?? from.y) - from.y) * t),
  };
}

/** A one-shot request for the map to centre on a point; a new `id` is a new request. */
export interface MapFocusRequest {
  readonly id: number;
  readonly point: CanvasPoint;
}
