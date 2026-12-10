/* eslint-disable react-hooks/refs */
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
import { MAP_LABEL_MIN_ZOOM } from '@/lib/desktopPrefs';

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
  const viewport = useStarMapViewport({ nodes, currentLocationId, insetBottomPx, shipFocus });

  const handleNodeTap = useCallback(
    (nodeId: string) => {
      if (viewport.shouldIgnoreTap()) return;
      if (mode === 'info') {
        onInfoModeNodeTap(nodeId);
      } else {
        onEditModeNodeTap(nodeId);
      }
    },
    [viewport, mode, onInfoModeNodeTap, onEditModeNodeTap]
  );

  const showLabels = viewport.showLabels;

  // ── Wheel zoom ─────────────────────────────────────────────────────────
  // Wheel up (deltaY < 0) zooms in, wheel down zooms out.
  const onWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.25 : 0.25;
      viewport.zoomBy(delta, viewport.localPoint(e.clientX, e.clientY));
    },
    [viewport]
  );

  const nodeList = Object.values(nodes);

  return (
    <div
      data-testid="star-map-canvas"
      data-low-zoom={viewport.transform.scale < MAP_LABEL_MIN_ZOOM}
      className="flex h-full min-h-[300px] w-full flex-1 touch-none flex-col overflow-hidden bg-background font-sans text-foreground select-none xl:min-h-0"
    >
      <div className="flex shrink-0 flex-col gap-1.5 border-b border-border px-2 py-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <MapModeSwitcher mode={mode} onModeChange={onModeChange} />
          <div className="flex items-center gap-1.5">
            <ZoomControls scale={viewport.transform.scale} onZoom={viewport.zoomBy} />
            <RecenterButton onClick={viewport.recenterOnShip} />
          </div>
        </div>
        {onLensChange ? <MapLensPills lens={lens} onLensChange={onLensChange} /> : null}
      </div>
      <div
        ref={viewport.containerRef}
        data-testid="star-map-viewport"
        className="relative min-h-0 flex-1"
        onPointerDown={viewport.handlePointerDown}
        onPointerMove={viewport.handlePointerMove}
        onPointerUp={viewport.handlePointerUp}
        onPointerCancel={viewport.handlePointerUp}
        onWheel={onWheel}
      >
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
              projection={viewport.projection}
            />
            <StarNodeLayer
              nodes={nodeList}
              currentLocationId={currentLocationId}
              activeRoute={activeRoute}
              inspectedNodeId={inspectedNodeId}
              showLabels={showLabels}
              hitSlopSize={viewport.hitSlopSize}
              onNodeTap={handleNodeTap}
              activeTransit={activeTransit}
              projection={viewport.projection}
              nodeTags={nodeTags}
              lens={lens}
            />
            {activeTransit ? (
              <TransitMarker
                transit={activeTransit}
                nodes={nodes}
                projection={viewport.projection}
              />
            ) : null}
            <ProbeMarkerLayer
              markers={probeMarkers}
              nodes={nodes}
              projection={viewport.projection}
            />
          </g>
        </svg>
      </div>
    </div>
  );
}
