import type { GameState } from '@/engine/gameStateMachine';
import type { RouteEdge, RouteSummary, StarNode } from '@/engine/mapTypes';
import { deriveActiveTransitVisual, routeAnchorId } from '@/engine/routeEngine';
import { buildMapBadges } from '@/lib/mapBadges';
import { lookup } from '@/lib/records';
import type { MapStageProps } from '@/components/map/MapStage';
import { piratedLaneIds } from './laneIntelView';
import { buildStarMapDetail } from './mapDetailView';
import { buildMapNodeTags } from './mapNodeView';
import { buildRouteSheetView } from './routeSheetView';

/** The star the course is anchored at: the ship's system, or the destination while in transit. */
function anchorNodeOf(state: GameState, nodes: Record<string, StarNode>): StarNode {
  const id = routeAnchorId(state);
  return (
    lookup(nodes, id) ??
    lookup(state.universeNodes, id) ?? {
      id,
      name: id,
      x: 0,
      y: 0,
      isDiscovered: true,
      hasSpaceport: false,
      isFrontier: false,
      safety: 'Safe',
      bodyCount: 0,
      resourceHints: [],
    }
  );
}

export type MapStageData = Pick<
  MapStageProps,
  | 'nodes'
  | 'edges'
  | 'currentLocationId'
  | 'routeAnchorId'
  | 'activeRoute'
  | 'activeTransit'
  | 'piratedEdgeIds'
  | 'nodeTags'
  | 'nodeBadges'
  | 'detail'
  | 'routeSheet'
  | 'summary'
> & { anchorNode: StarNode };

/** Everything the Star Map stage reads, resolved once per render from engine state. */
export function buildMapStageData(
  state: GameState,
  nodes: Record<string, StarNode>,
  edges: RouteEdge[],
  summary: RouteSummary
): MapStageData {
  return {
    nodes,
    edges,
    currentLocationId: state.currentLocationId,
    routeAnchorId: routeAnchorId(state),
    activeRoute: [...state.activeRoute],
    activeTransit: deriveActiveTransitVisual(state),
    piratedEdgeIds: piratedLaneIds(state, edges),
    nodeTags: buildMapNodeTags(state, nodes),
    nodeBadges: buildMapBadges(state, nodes),
    detail: buildStarMapDetail(state),
    routeSheet: buildRouteSheetView(state, summary),
    summary,
    anchorNode: anchorNodeOf(state, nodes),
  };
}
