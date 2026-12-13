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
import {
  StarNodeLayer,
  type RouteNodeAnnotation,
  type RouteTotalsAnnotation,
} from './StarNodeLayer';
import { TransitMarker } from './TransitMarker';
import { ProbeMarkerLayer } from './ProbeMarkerLayer';
import type { ProbeMarkerView } from '@/lib/probeView';
import { RecenterButton } from './RecenterButton';
import { MAP_LABEL_MIN_ZOOM } from '@/lib/desktopPrefs';

export interface StarMapCanvasProps {
  nodes: Record<string, StarNode>;
  edges: RouteEdge[];
  currentLocationId: string;
  activeRoute: string[];
  mode: MapInteractionMode;
  inspectedNodeId: string | null;
  activeTransit?: ActiveTransitVisual | null;
  /** Unmanned probes in flight, drawn as telemetry markers. */
  probeMarkers?: readonly ProbeMarkerView[];
  onModeChange: (mode: MapInteractionMode) => void;
  onEditModeNodeTap: (nodeId: string) => void;
  onInfoModeNodeTap: (nodeId: string) => void;
  /** Bottom region (CSS px) occluded by an overlay such as a bottom drawer.
   *  Auto-fit centers content in the visible area above the inset. Default 0. */
  insetBottomPx?: number;
  /** Cumulative route energy per route node id, drawn under each route node's name. */
  routeAnnotations?: Readonly<Record<string, RouteNodeAnnotation>>;
  /** Route totals caption drawn under the final route node. */
  routeTotals?: RouteTotalsAnnotation | null;
}

export type { RouteNodeAnnotation, RouteTotalsAnnotation };

/** Interactive Star Map: pan/pinch, wheel-zoom, auto-center, mode switcher, re-center button. */
export function StarMapCanvas(props: StarMapCanvasProps) {
  const {
    nodes,
    edges,
    currentLocationId,
    activeRoute,
    mode,
    inspectedNodeId,
    activeTransit = null,
    probeMarkers = [],
    onModeChange,
    onEditModeNodeTap,
    onInfoModeNodeTap,
    insetBottomPx = 0,
    routeAnnotations,
    routeTotals = null,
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

  const onPointerDown = viewport.handlePointerDown;
  const onPointerMove = viewport.handlePointerMove;
  const onPointerUp = viewport.handlePointerUp;
  const onPointerCancel = viewport.handlePointerUp;
  const recenterOnShip = viewport.recenterOnShip;

  const nodeList = Object.values(nodes);

  return (
    <div
      ref={viewport.containerRef}
      data-testid="star-map-canvas"
      data-low-zoom={viewport.transform.scale < MAP_LABEL_MIN_ZOOM}
      className="relative h-full min-h-0 w-full flex-1 touch-none overflow-hidden bg-background font-sans text-foreground select-none"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onWheel={onWheel}
    >
      <MapModeSwitcher mode={mode} onModeChange={onModeChange} />
      <ZoomControls scale={viewport.transform.scale} onZoom={viewport.zoomBy} />
      <svg className="h-full w-full">
        {/* No group scale: stars are projected to screen px so zoom adds spacing, not font weight. */}
        <g data-testid="star-map-scene">
          <RouteEdgeLayer
            edges={edges}
            nodes={nodes}
            currentLocationId={currentLocationId}
            activeRoute={activeRoute}
            showLabels={showLabels}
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
            routeAnnotations={routeAnnotations}
            routeTotals={routeTotals}
            showCumulativeAnnotations={viewport.transform.scale >= MAP_LABEL_MIN_ZOOM}
          />
          {activeTransit ? (
            <TransitMarker transit={activeTransit} nodes={nodes} projection={viewport.projection} />
          ) : null}
          <ProbeMarkerLayer markers={probeMarkers} nodes={nodes} projection={viewport.projection} />
        </g>
      </svg>
      <RecenterButton onClick={recenterOnShip} />
    </div>
  );
}
