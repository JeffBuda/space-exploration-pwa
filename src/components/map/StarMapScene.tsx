import type { ActiveTransitVisual, RouteEdge, StarNode } from '@/engine/mapTypes';
import type { StarMapDetail } from '@/lib/mapDetail';
import type { MapFocusPath } from '@/lib/contractFocus';
import type { MapProjection } from '@/lib/mapProjection';
import { showsOrbits, type MapZoomTier } from '@/lib/mapZoomTier';
import type { MapBadges } from '@/lib/mapBadges';
import type { MapNodeTag } from '@/lib/mapNodeTags';
import type { ProbeMarkerView } from '@/lib/probeView';
import { ProbeMarkerLayer } from './ProbeMarkerLayer';
import { RouteEdgeLayer } from './RouteEdgeLayer';
import { SectorBackdrop } from './SectorBackdrop';
import { StarNodeLayer } from './StarNodeLayer';
import { SystemExpansionLayer } from './SystemExpansionLayer';
import { TransitMarker } from './TransitMarker';
import type { TransitReadoutView } from './TransitReadout';

export interface StarMapSceneProps {
  nodes: Record<string, StarNode>;
  edges: RouteEdge[];
  detail?: StarMapDetail;
  focusPath?: MapFocusPath | null;
  currentLocationId: string;
  routeAnchorId: string;
  activeRoute: string[];
  inspectedNodeId: string | null;
  activeTransit: ActiveTransitVisual | null;
  /** The warp countdown drawn under the moving ship. */
  transitReadout?: TransitReadoutView;
  piratedEdgeIds: readonly string[];
  probeMarkers: readonly ProbeMarkerView[];
  nodeTags?: Readonly<Record<string, MapNodeTag>>;
  nodeBadges?: MapBadges;
  projection: MapProjection;
  tier: MapZoomTier;
  selectedBodyId?: string | null;
  zoom: number;
  viewport: { width: number; height: number };
  showLabels: boolean;
  hitSlopSize: number;
  onNodeTap: (nodeId: string) => void;
  onNodeHover?: (nodeId: string | null) => void;
  onBodyTap?: (systemId: string, bodyId: string) => void;
  onPortTap?: (systemId: string) => void;
}

/** Every Star Map layer in paint order: backdrop, lanes, expanded systems, stars, ship, probes. */
export function StarMapScene(props: StarMapSceneProps) {
  const { nodes, detail, projection, tier, activeTransit } = props;
  const nodeList = Object.values(nodes);
  return (
    <g data-testid="star-map-scene">
      {detail ? (
        <SectorBackdrop backdrop={detail.backdrop} projection={projection} tier={tier} />
      ) : null}
      <RouteEdgeLayer
        edges={props.edges}
        piratedEdgeIds={props.piratedEdgeIds}
        contractEdgeIds={detail?.contractEdgeIds}
        focusEdgeIds={props.focusPath?.edgeIds}
        nodes={nodes}
        routeAnchorId={props.routeAnchorId}
        activeRoute={props.activeRoute}
        tier={tier}
        activeTransit={activeTransit}
        projection={projection}
      />
      {detail && showsOrbits(tier) ? (
        <SystemExpansionLayer
          nodes={nodeList}
          detail={detail}
          projection={projection}
          zoom={props.zoom}
          tier={tier}
          selectedBodyId={props.selectedBodyId}
          viewport={props.viewport}
          hitSize={props.hitSlopSize}
          onBodyTap={props.onBodyTap}
          onPortTap={props.onPortTap}
        />
      ) : null}
      <StarNodeLayer
        nodes={nodeList}
        currentLocationId={props.currentLocationId}
        activeRoute={props.activeRoute}
        inspectedNodeId={props.inspectedNodeId}
        showLabels={props.showLabels}
        hitSlopSize={props.hitSlopSize}
        onNodeTap={props.onNodeTap}
        onNodeHover={props.onNodeHover}
        activeTransit={activeTransit}
        projection={projection}
        nodeTags={props.nodeTags}
        nodeBadges={props.nodeBadges}
        detail={detail}
        focusNodeIds={props.focusPath?.nodeIds}
      />
      {activeTransit ? (
        <TransitMarker
          transit={activeTransit}
          nodes={nodes}
          projection={projection}
          readout={props.transitReadout}
        />
      ) : null}
      <ProbeMarkerLayer
        markers={props.probeMarkers}
        nodes={nodes}
        projection={projection}
        tier={tier}
      />
    </g>
  );
}
