import type { GameState } from '@/engine/gameStateMachine';
import type { RouteEdge, StarNode } from '@/engine/mapTypes';
import { deriveActiveTransitVisual, routeAnchorId } from '@/engine/routeEngine';
import type { TransitMapProps } from '@/components/map/TransitMap';
import { piratedLaneIds } from './laneIntelView';
import { buildStarMapDetail } from './mapDetailView';
import { buildMapNodeTags } from './mapNodeView';

/** Everything the in-transit star map reads, resolved once per render from engine state. */
export function buildTransitMapView(
  state: GameState,
  nodes: Record<string, StarNode>,
  edges: RouteEdge[]
): TransitMapProps {
  return {
    nodes,
    edges,
    currentLocationId: state.currentLocationId,
    routeAnchorId: routeAnchorId(state),
    activeRoute: [...state.activeRoute],
    activeTransit: deriveActiveTransitVisual(state),
    piratedEdgeIds: piratedLaneIds(state, edges),
    nodeTags: buildMapNodeTags(state, nodes),
    detail: buildStarMapDetail(state),
  };
}
