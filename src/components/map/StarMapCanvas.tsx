import { useCallback, useMemo } from 'react';
import { GAME_CONSTANTS } from '@/engine/constants';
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
import type { ProbeMarkerView } from '@/lib/probeView';
import { RecenterButton } from './RecenterButton';
import { StarMapScene } from './StarMapScene';
import type { MapNodeTag } from '@/lib/mapNodeTags';
import { AutobotPill } from './AutobotPill';
import type { AutobotPillView } from '@/lib/autobotView';
import type { StarMapDetail } from '@/lib/mapDetail';
import { mapZoomTier } from '@/lib/mapZoomTier';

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
  /** Zoom-tier detail (backdrop, expanded systems, contract lanes); omit for the plain map. */
  detail?: StarMapDetail;
  /** AutoBot status pill overlay, shown while a charter is on the books. */
  autobot?: AutobotPillView | null;
  onAutobotAction?: (control: AutobotPillView['action']['control']) => void;
  onModeChange: (mode: MapInteractionMode) => void;
  onEditModeNodeTap: (nodeId: string) => void;
  onInfoModeNodeTap: (nodeId: string) => void;
  /** Bottom region (CSS px) occluded by an overlay such as a bottom drawer.
   *  Auto-fit centers content in the visible area above the inset. Default 0. */
  insetBottomPx?: number;
  /** Hides the Plan/Info switch: the map only pans, zooms and inspects (e.g. while warping). */
  readOnly?: boolean;
  /** Zoom and re-center float translucent over the map instead of a bar above it (read-only maps). */
  floatingControls?: boolean;
}

interface MapControlsBarProps {
  floating: boolean;
  modeSwitcher: React.ReactNode;
  scale: number;
  onZoom: (factor: number) => void;
  onRecenter: () => void;
}

/** Top bar: the mode switch (editable maps) with zoom and re-center. Floats over the map when `floating`. */
function MapControlsBar({
  floating,
  modeSwitcher,
  scale,
  onZoom,
  onRecenter,
}: MapControlsBarProps) {
  if (floating) {
    return (
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-end p-2">
        <div className="pointer-events-auto flex items-center gap-1.5">
          <ZoomControls floating scale={scale} onZoom={onZoom} />
          <RecenterButton floating onClick={onRecenter} />
        </div>
      </div>
    );
  }
  return (
    <div className="flex shrink-0 flex-col gap-1.5 border-b border-border px-2 py-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {modeSwitcher}
        <div className="ml-auto flex items-center gap-1.5">
          <ZoomControls scale={scale} onZoom={onZoom} />
          <RecenterButton onClick={onRecenter} />
        </div>
      </div>
    </div>
  );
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
    detail,
    autobot = null,
    onAutobotAction,
    onModeChange,
    onEditModeNodeTap,
    onInfoModeNodeTap,
    insetBottomPx = 0,
    readOnly = false,
    floatingControls = false,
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
    viewportSize,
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
      const factor = e.deltaY > 0 ? 1 / GAME_CONSTANTS.MAP_ZOOM_STEP : GAME_CONSTANTS.MAP_ZOOM_STEP;
      zoomBy(factor, localPoint(e.clientX, e.clientY));
    },
    [zoomBy, localPoint]
  );

  const tier = mapZoomTier(transform.scale);

  return (
    <div
      data-testid="star-map-canvas"
      data-low-zoom={tier === 'sector'}
      data-zoom-tier={tier}
      className="flex h-full min-h-[300px] w-full flex-1 touch-none flex-col overflow-hidden bg-background font-sans text-foreground select-none xl:min-h-0"
    >
      <MapControlsBar
        floating={floatingControls}
        modeSwitcher={readOnly ? null : <MapModeSwitcher mode={mode} onModeChange={onModeChange} />}
        scale={transform.scale}
        onZoom={zoomBy}
        onRecenter={recenterOnShip}
      />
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
          <StarMapScene
            nodes={nodes}
            edges={edges}
            detail={detail}
            currentLocationId={currentLocationId}
            routeAnchorId={routeAnchorId}
            activeRoute={activeRoute}
            inspectedNodeId={inspectedNodeId}
            activeTransit={activeTransit}
            piratedEdgeIds={piratedEdgeIds}
            probeMarkers={probeMarkers}
            nodeTags={nodeTags}
            projection={projection}
            tier={tier}
            zoom={transform.scale}
            viewport={viewportSize}
            showLabels={showLabels}
            hitSlopSize={hitSlopSize}
            onNodeTap={handleNodeTap}
          />
        </svg>
      </div>
    </div>
  );
}
