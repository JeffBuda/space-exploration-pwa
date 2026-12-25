import { useCallback, useMemo, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { GAME_CONSTANTS } from '@/engine/constants';
import { computeTransitPose } from '@/engine/routeEngine';
import { useMapTapHandlers } from '@/hooks/useMapTapHandlers';
import { useStarMapViewport } from '@/hooks/useStarMapViewport';
import type {
  ActiveTransitVisual,
  MapInteractionMode,
  RouteEdge,
  StarNode,
} from '@/engine/mapTypes';
import type { ProbeMarkerView } from '@/lib/probeView';
import { StarMapScene } from './StarMapScene';
import { MapControlsBar } from './MapControlsBar';
import { CanvasOverlay } from './CanvasOverlay';
import type { MapBadges } from '@/lib/mapBadges';
import type { MapNodeTag } from '@/lib/mapNodeTags';
import type { StarMapDetail } from '@/lib/mapDetail';
import type { MapFocusPath } from '@/lib/contractFocus';
import { mapZoomTier, type MapZoomTier } from '@/lib/mapZoomTier';

/** Content the canvas portals into a mount point outside the map, built from the live zoom tier. */
export interface MapDockSlot {
  readonly target: HTMLElement | null;
  readonly render: (tier: MapZoomTier) => ReactNode;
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
  /** Per-star badges (deliveries due, colonies, hacked bots, a freighter to breach). */
  nodeBadges?: MapBadges;
  /** Zoom-tier detail (backdrop, expanded systems, contract lanes); omit for the plain map. */
  detail?: StarMapDetail;
  /** Lanes and stars of the contract route the player picked; drawn bold in the contract colour. */
  focusPath?: MapFocusPath | null;
  /** AutoPylot is flying or holding: the camera follows the ship. */
  autopylotFollowing?: boolean;
  onModeChange: (mode: MapInteractionMode) => void;
  onEditModeNodeTap: (nodeId: string) => void;
  onInfoModeNodeTap: (nodeId: string) => void;
  /** The ship's own system: framed at the deep tier on arrival and when its star is tapped. */
  frameSystemId?: string | null;
  /** Body the player picked for details; its ring lights up and the rest dim. */
  selectedBodyId?: string | null;
  /** A tap on empty space (not a star, body or control). */
  onBackgroundTap?: () => void;
  /** Mount point and builder for tier-dependent controls (the hub's actions). */
  dock?: MapDockSlot;
  /** A body or moon was tapped (inspect-first; never changes the game). */
  onBodyTap?: (systemId: string, bodyId: string) => void;
  /** Deep zoom: a Spaceport was tapped (inspect-first). */
  onPortTap?: (systemId: string) => void;
  /** A blocking sheet holds the ship: the Edit / View switch is disabled. */
  locked?: boolean;
  /** Bottom region (CSS px) occluded by an overlay such as a bottom drawer.
   *  Auto-fit centers content in the visible area above the inset. Default 0. */
  insetBottomPx?: number;
  /** Hides the Plan/Info switch: the map only pans, zooms and inspects (e.g. while warping). */
  readOnly?: boolean;
  /** Desktop: one interaction for every star (no Edit / View switch), plus a "Show whole chart" control. */
  unifiedInteraction?: boolean;
  /** Pointer or keyboard focus entered (id) or left (null) a star. */
  onNodeHover?: (nodeId: string | null) => void;
  /** A phase sheet is docked over the right edge: frame the map and keep its controls clear of it. */
  sheetDocked?: boolean;
  /** Drawn over the stars below the toolbar (the ship status card); it never takes the pointer. */
  overlay?: ReactNode;
  /** Zoom and re-center float translucent over the map instead of a bar above it (read-only maps). */
  floatingControls?: boolean;
  /** Shown in the toolbar beside the mode switch. */
  toolbarInfo?: ReactNode;
}

function DockPortal({ dock, tier }: { dock?: MapDockSlot; tier: MapZoomTier }) {
  return dock?.target ? createPortal(dock.render(tier), dock.target) : null;
}

/** The mode switch hides on read-only maps and under a unified interaction, which gets Show whole chart instead. */
function controlsOptions(
  { readOnly, unifiedInteraction, mode }: StarMapCanvasProps,
  fitChart: () => void
) {
  return {
    mode: readOnly || unifiedInteraction ? undefined : mode,
    onFitChart: unifiedInteraction ? fitChart : undefined,
  };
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
    autopylotFollowing = false,
    onModeChange,
    onEditModeNodeTap,
    onInfoModeNodeTap,
    onBodyTap,
    onPortTap,
    frameSystemId,
    selectedBodyId,
    onBackgroundTap,
    dock,
    insetBottomPx = 0,
    floatingControls,
    sheetDocked = false,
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
    fitChart,
    focusSystem,
    shouldIgnoreTap,
    showLabels,
    transform,
    viewportSize,
    zoomBy,
  } = useStarMapViewport({
    nodes,
    currentLocationId,
    insetBottomPx,
    shipFocus,
    followShip: autopylotFollowing,
    sheetDocked,
    frameSystemId,
  });

  const { handleNodeTap, handleBodyTap, handlePortTap, handleViewportPointerUp } =
    useMapTapHandlers({
      mode,
      frameSystemId,
      focusSystem,
      shouldIgnoreTap,
      handlePointerUp,
      onInfoModeNodeTap,
      onEditModeNodeTap,
      onBodyTap,
      onPortTap,
      onBackgroundTap,
    });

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
      className="flex h-full min-h-0 w-full flex-1 touch-none flex-col overflow-hidden bg-space font-sans text-foreground select-none"
    >
      <MapControlsBar
        floating={floatingControls}
        {...controlsOptions(props, fitChart)}
        onModeChange={onModeChange}
        locked={props.locked}
        sheetDocked={sheetDocked}
        scale={transform.scale}
        onZoom={zoomBy}
        onRecenter={recenterOnShip}
        onInspectSystem={() => focusSystem(currentLocationId)}
        toolbarInfo={props.toolbarInfo}
      />
      <div className="relative min-h-0 flex-1">
        <div
          ref={containerRef}
          data-testid="star-map-viewport"
          className="absolute inset-0"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handleViewportPointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={onWheel}
        >
          <svg className="h-full w-full">
            {/* No group scale: stars are projected to screen px so zoom adds spacing, not font weight. */}
            <StarMapScene
              nodes={nodes}
              edges={edges}
              detail={detail}
              focusPath={props.focusPath}
              currentLocationId={currentLocationId}
              routeAnchorId={routeAnchorId}
              activeRoute={activeRoute}
              inspectedNodeId={inspectedNodeId}
              activeTransit={activeTransit}
              piratedEdgeIds={piratedEdgeIds}
              probeMarkers={probeMarkers}
              nodeTags={nodeTags}
              nodeBadges={props.nodeBadges}
              projection={projection}
              tier={tier}
              selectedBodyId={selectedBodyId}
              zoom={transform.scale}
              viewport={viewportSize}
              showLabels={showLabels}
              hitSlopSize={hitSlopSize}
              onNodeTap={handleNodeTap}
              onNodeHover={props.onNodeHover}
              onBodyTap={onBodyTap ? handleBodyTap : undefined}
              onPortTap={onPortTap ? handlePortTap : undefined}
            />
          </svg>
        </div>
        <CanvasOverlay belowFloatingControls={floatingControls === true}>
          {props.overlay}
        </CanvasOverlay>
      </div>
      <DockPortal dock={dock} tier={tier} />
    </div>
  );
}
