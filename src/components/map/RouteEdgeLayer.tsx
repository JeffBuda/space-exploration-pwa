import { buildAnchoredChain } from '@/engine/routeEngine';
import type { ActiveTransitVisual, RouteEdge, StarNode } from '@/engine/mapTypes';
import type { MapProjection } from '@/lib/mapProjection';
import type { MapZoomTier } from '@/lib/mapZoomTier';
import { RouteEdge as RouteEdgeView } from './RouteEdge';

export interface RouteEdgeLayerProps {
  edges: RouteEdge[];
  /** Lanes known to be pirated; every other lane draws as plain. */
  piratedEdgeIds?: readonly string[];
  nodes: Record<string, StarNode>;
  /** Where the planned course starts: the destination of the leg in flight, else the ship's system. */
  routeAnchorId: string;
  /** Ordered planned stops after the anchor. Never contains `routeAnchorId`; it is
   *  sanitized again here so a stale or malformed route can never mis-anchor. */
  activeRoute: readonly string[];
  tier?: MapZoomTier;
  /** Lanes on the shortest path to an active contract's destination. */
  contractEdgeIds?: readonly string[];
  /** Lanes of the contract route the player picked: bolder than any other lane. */
  focusEdgeIds?: readonly string[];
  /** The ship's live position on a lane, or null when it is stationary. */
  activeTransit?: ActiveTransitVisual | null;
  /** Zoom-aware screen projection (defaults to the 1:1 identity inside each edge). */
  projection?: MapProjection;
}

/** True when `edge` is the lane the ship is flying (in either direction). */
function isTransitEdge(edge: RouteEdge, transit: ActiveTransitVisual | null): boolean {
  if (!transit) return false;
  return (
    (edge.sourceId === transit.fromNodeId && edge.targetId === transit.toNodeId) ||
    (edge.sourceId === transit.toNodeId && edge.targetId === transit.fromNodeId)
  );
}

/** Map each edge id on the active chain to its 1-based hop number.
 *  `chain[i] -> chain[i + 1]` is Hop `i + 1`. */
function buildHopByEdgeId(chain: readonly string[], edges: readonly RouteEdge[]) {
  const hopByEdgeId = new Map<string, number>();
  for (let i = 0; i < chain.length - 1; i++) {
    const a = chain[i];
    const b = chain[i + 1];
    const edge = edges.find(
      (e) => (e.sourceId === a && e.targetId === b) || (e.sourceId === b && e.targetId === a)
    );
    if (edge) hopByEdgeId.set(edge.id, i + 1);
  }
  return hopByEdgeId;
}

export function RouteEdgeLayer({
  edges,
  piratedEdgeIds = [],
  nodes,
  routeAnchorId,
  activeRoute,
  tier,
  contractEdgeIds = [],
  focusEdgeIds = [],
  activeTransit = null,
  projection,
}: RouteEdgeLayerProps) {
  const chain = buildAnchoredChain(routeAnchorId, activeRoute);
  const hopByEdgeId = buildHopByEdgeId(chain, edges);

  return (
    <>
      {edges.map((edge) => {
        const hopNumber = hopByEdgeId.get(edge.id) ?? 0;
        const isFocus = focusEdgeIds.includes(edge.id);
        return (
          <RouteEdgeView
            key={edge.id}
            edge={edge}
            nodes={nodes}
            isActive={hopNumber > 0}
            isPirated={piratedEdgeIds.includes(edge.id)}
            isContract={isFocus || contractEdgeIds.includes(edge.id)}
            isFocus={isFocus}
            hopNumber={hopNumber}
            tier={tier}
            projection={projection}
            transit={isTransitEdge(edge, activeTransit) ? activeTransit : null}
          />
        );
      })}
    </>
  );
}
