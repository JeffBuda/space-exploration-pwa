/* eslint-disable react-hooks/refs */
import { useCallback, useMemo, type RefObject } from 'react';
import { lyToCanvasPx } from '@/engine/constants';
import { useStarMapViewport } from '@/hooks/useStarMapViewport';
import type {
  ActiveTransitVisual,
  MapInteractionMode,
  RouteEdge,
  StarNode,
  ViewportTransform,
} from '@/engine/mapTypes';
import { MapModeSwitcher } from './MapModeSwitcher';
import { ZoomControls } from './ZoomControls';
import { RouteEdgeLayer } from './RouteEdgeLayer';
import { StarNodeLayer } from './StarNodeLayer';
import { TransitMarker } from './TransitMarker';
import { ProbeMarkerLayer } from './ProbeMarkerLayer';
import type { ProbeMarkerView } from '@/lib/probeView';
import { RecenterButton } from './RecenterButton';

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
}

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
  } = props;

  const viewport = useStarMapViewport({ nodes, currentLocationId, insetBottomPx });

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

  const transitMarker = useMemo(() => {
    if (!activeTransit) return null;
    const from = nodes[activeTransit.fromNodeId];
    const to = nodes[activeTransit.toNodeId];
    if (!from || !to) return null;
    const prog = Math.min(1, Math.max(0, activeTransit.progressRatio));
    const transform: ViewportTransform = {
      x: lyToCanvasPx(from.x + (to.x - from.x) * prog),
      y: lyToCanvasPx(from.y + (to.y - from.y) * prog),
      scale: 1,
    };
    return {
      x: transform.x,
      y: transform.y,
      fromNodeId: activeTransit.fromNodeId,
      toNodeId: activeTransit.toNodeId,
    };
  }, [activeTransit, nodes]);

  // ── Wheel zoom ─────────────────────────────────────────────────────────
  // Wheel up (deltaY < 0) zooms in, wheel down zooms out.
  const onWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.25 : 0.25;
      viewport.zoomBy(delta);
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
      ref={viewport.containerRef as unknown as RefObject<HTMLDivElement>}
      data-testid="star-map-canvas"
      className="relative h-full min-h-[300px] w-full flex-1 touch-none overflow-hidden bg-background font-sans text-foreground select-none"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onWheel={onWheel}
    >
      <MapModeSwitcher mode={mode} onModeChange={onModeChange} />
      <ZoomControls scale={viewport.transform.scale} onZoom={viewport.zoomBy} />
      <svg className="h-full w-full">
        <g
          transform={`translate(${viewport.transform.x}, ${viewport.transform.y}) scale(${viewport.transform.scale})`}
        >
          <RouteEdgeLayer
            edges={edges}
            nodes={nodes}
            currentLocationId={currentLocationId}
            activeRoute={activeRoute}
            showLabels={showLabels}
          />
          <StarNodeLayer
            nodes={nodeList}
            currentLocationId={currentLocationId}
            activeRoute={activeRoute}
            inspectedNodeId={inspectedNodeId}
            showLabels={showLabels}
            hitSlopSize={viewport.hitSlopSize}
            onNodeTap={handleNodeTap}
            transitMarkerActive={transitMarker === null}
          />
          {activeTransit ? <TransitMarker transit={activeTransit} nodes={nodes} /> : null}
          <ProbeMarkerLayer markers={probeMarkers} nodes={nodes} />
        </g>
      </svg>
      <RecenterButton onClick={recenterOnShip} />
    </div>
  );
}
