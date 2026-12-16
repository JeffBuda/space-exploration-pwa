import { useCallback, useMemo } from 'react';
import { computeTransitPose } from '@/engine/routeEngine';
import { useStarMapViewport } from '@/hooks/useStarMapViewport';
import type {
  ActiveTransitVisual,
  MapInteractionMode,
  RouteEdge,
  StarNode,
} from '@/engine/mapTypes';
import { MapModeSwitcher } from './MapModeSwitcher';
import { ZoomControls } from './ZoomControls';
import { RouteEdgeLayer } from './RouteEdgeLayer';
import { StarNodeLayer } from './StarNodeLayer';
import { TransitMarker } from './TransitMarker';
import { ProbeMarkerLayer } from './ProbeMarkerLayer';
import type { ProbeMarkerView } from '@/lib/probeView';
import { RecenterButton } from './RecenterButton';
import type { MapNodeTag } from '@/lib/mapNodeTags';
import type { LaneIntelView, MapLens } from '@/lib/mapLens';
import { MapLensPills } from './MapLensPills';
import { AutobotPill } from './AutobotPill';
import type { AutobotPillView } from '@/lib/autobotView';
import { MAP_LABEL_MIN_ZOOM } from '@/lib/desktopPrefs';

/** The AutoBot pill floating over the viewport top, or nothing while no charter runs. */
function AutobotOverlay({
  autobot,
  onAutobotAction,
}: {
  autobot: AutobotPillView | null;
  onAutobotAction?: (control: AutobotPillView['action']['control']) => void;
}) {
  if (autobot === null || onAutobotAction === undefined) return null;
  return (
    <div className="pointer-events-none absolute inset-x-2 top-2 z-10">
      <AutobotPill view={autobot} onAction={onAutobotAction} />
    </div>
  );
}

export interface StarMapCanvasProps {
  nodes: Record<string, StarNode>;
  edges: RouteEdge[];
  currentLocationId: string;
  /** Where the planned course starts: the destination of the leg in flight, else the ship's system. */
  routeAnchorId: string;
  activeRoute: string[];
  mode: MapInteractionMode;
  inspectedNodeId: string | null;
  activeTransit?: ActiveTransitVisual | null;
  /** Lanes the player knows are pirated (earned intel only); drawn red-dashed. */
  piratedEdgeIds?: readonly string[];
  /** Unmanned probes in flight, drawn as telemetry markers. */
  probeMarkers?: readonly ProbeMarkerView[];
  /** Per-star tags (★ Codex target, PORT, unscanned); omit to show PORT / unscanned only. */
  nodeTags?: Readonly<Record<string, MapNodeTag>>;
  lens?: MapLens;
  onLensChange?: (lens: MapLens) => void;
  /** Per-lane intel for the Risk lens, by edge id. */
  laneIntel?: Readonly<Record<string, LaneIntelView>>;
  /** AutoBot status pill overlay, shown while a charter is on the books. */
  autobot?: AutobotPillView | null;
  onAutobotAction?: (control: AutobotPillView['action']['control']) => void;
  onModeChange: (mode: MapInteractionMode) => void;
  onEditModeNodeTap: (nodeId: string) => void;
  onInfoModeNodeTap: (nodeId: string) => void;
  /** Bottom region (CSS px) occluded by an overlay such as a bottom drawer.
   *  Auto-fit centers content in the visible area above the inset. Default 0. */
  insetBottomPx?: number;
}

/** Interactive Star Map: pan/pinch, wheel-zoom, auto-center, mode switcher, re-center button. */
export function StarMapCanvas(props: StarMapCanvasProps) {
  const {
    nodes,
    edges,
    currentLocationId,
    routeAnchorId,
    activeRoute,
    mode,
    inspectedNodeId,
    activeTransit = null,
    probeMarkers = [],
    piratedEdgeIds = [],
    nodeTags,
    lens = 'route',
    onLensChange,
    autobot = null,
    onAutobotAction,
    laneIntel,
    onModeChange,
    onEditModeNodeTap,
    onInfoModeNodeTap,
    insetBottomPx = 0,
  } = props;

  // Mid-lane the ship is the interpolated point on the edge, not the origin star.
  const shipFocus = useMemo(
    () => (activeTransit ? (computeTransitPose(nodes, activeTransit)?.position ?? null) : null),
    [activeTransit, nodes]
  );
  const {
    containerRef,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    hitSlopSize,
    localPoint,
    projection,
    recenterOnShip,
    shouldIgnoreTap,
    showLabels,
    transform,
    zoomBy,
  } = useStarMapViewport({ nodes, currentLocationId, insetBottomPx, shipFocus });

  const handleNodeTap = useCallback(
    (nodeId: string) => {
      if (shouldIgnoreTap()) return;
      if (mode === 'info') {
        onInfoModeNodeTap(nodeId);
      } else {
        onEditModeNodeTap(nodeId);
      }
    },
    [shouldIgnoreTap, mode, onInfoModeNodeTap, onEditModeNodeTap]
  );

  // ── Wheel zoom ─────────────────────────────────────────────────────────
  // Wheel up (deltaY < 0) zooms in, wheel down zooms out.
  const onWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.25 : 0.25;
      zoomBy(delta, localPoint(e.clientX, e.clientY));
    },
    [zoomBy, localPoint]
  );

  const nodeList = Object.values(nodes);

  return (
    <div
      data-testid="star-map-canvas"
      data-low-zoom={transform.scale < MAP_LABEL_MIN_ZOOM}
      className="flex h-full min-h-[300px] w-full flex-1 touch-none flex-col overflow-hidden bg-background font-sans text-foreground select-none xl:min-h-0"
    >
      <div className="flex shrink-0 flex-col gap-1.5 border-b border-border px-2 py-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <MapModeSwitcher mode={mode} onModeChange={onModeChange} />
          <div className="flex items-center gap-1.5">
            <ZoomControls scale={transform.scale} onZoom={zoomBy} />
            <RecenterButton onClick={recenterOnShip} />
          </div>
        </div>
        {onLensChange ? <MapLensPills lens={lens} onLensChange={onLensChange} /> : null}
      </div>
      <div
        ref={containerRef}
        data-testid="star-map-viewport"
        className="relative min-h-0 flex-1"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={onWheel}
      >
        <AutobotOverlay autobot={autobot} onAutobotAction={onAutobotAction} />
        <svg className="h-full w-full">
          {/* No group scale: stars are projected to screen px so zoom adds spacing, not font weight. */}
          <g data-testid="star-map-scene">
            <RouteEdgeLayer
              edges={edges}
              piratedEdgeIds={piratedEdgeIds}
              nodes={nodes}
              routeAnchorId={routeAnchorId}
              activeRoute={activeRoute}
              showLabels={showLabels}
              lens={lens}
              laneIntel={laneIntel}
              activeTransit={activeTransit}
              projection={projection}
            />
            <StarNodeLayer
              nodes={nodeList}
              currentLocationId={currentLocationId}
              activeRoute={activeRoute}
              inspectedNodeId={inspectedNodeId}
              showLabels={showLabels}
              hitSlopSize={hitSlopSize}
              onNodeTap={handleNodeTap}
              activeTransit={activeTransit}
              projection={projection}
              nodeTags={nodeTags}
              lens={lens}
            />
            {activeTransit ? (
              <TransitMarker transit={activeTransit} nodes={nodes} projection={projection} />
            ) : null}
            <ProbeMarkerLayer markers={probeMarkers} nodes={nodes} projection={projection} />
          </g>
        </svg>
      </div>
    </div>
  );
}
