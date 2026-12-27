import { useMemo, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { computeTransitPose } from '@/engine/routeEngine';
import { useMapTapHandlers } from '@/hooks/useMapTapHandlers';
import { useStarMapViewport } from '@/hooks/useStarMapViewport';
import type { ActiveTransitVisual, RouteEdge, StarNode } from '@/engine/mapTypes';
import type { ProbeMarkerView } from '@/lib/probeView';
import { StarMapScene } from './StarMapScene';
import type { TransitReadoutView } from './TransitReadout';
import { MapCanvasBar, MapCanvasRail } from './MapCanvasControls';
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
  /** The star the player picked: it is ringed on the map. */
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
  /** A star was tapped: the owner selects it (and, at the ship's own system, the map frames it first). */
  onNodeTap: (nodeId: string) => void;
  /** The ship's own system: framed at the deep tier on arrival and when its star is tapped. */
  frameSystemId?: string | null;
  /** Body the player picked for details; its ring lights up and the rest dim. */
  selectedBodyId?: string | null;
  /** Drawn at the bottom of the map column, left of the rail: the selection sheet. */
  sheet?: ReactNode;
  /** A tap on empty space (not a star, body or control). */
  onBackgroundTap?: () => void;
  /** Mount point and builder for tier-dependent controls (the hub's actions). */
  dock?: MapDockSlot;
  /** A body or moon was tapped (selects it; never changes the game). */
  onBodyTap?: (systemId: string, bodyId: string) => void;
  /** Deep zoom: a Spaceport was tapped (selects its system). */
  onPortTap?: (systemId: string) => void;
  /** Bottom region (CSS px) occluded by an overlay such as a bottom drawer.
   *  Auto-fit centers content in the visible area above the inset. Default 0. */
  insetBottomPx?: number;
  /** Desktop: one interaction for every star and a top bar (zoom buttons, "Show whole chart"). Off, the controls are the side rail. */
  unifiedInteraction?: boolean;
  /** Pointer or keyboard focus entered (id) or left (null) a star. */
  onNodeHover?: (nodeId: string | null) => void;
  /** A phase sheet is docked over the right edge: frame the map and keep its controls clear of it. */
  sheetDocked?: boolean;
  /** Drawn over the stars below the toolbar (the ship status card); it never takes the pointer. */
  overlay?: ReactNode;
  /** Zoom and re-center float translucent over the map instead of the side rail (read-only maps). */
  floatingControls?: boolean;
  /** The warp countdown drawn under the ship while it is in transit. */
  transitReadout?: TransitReadoutView;
}

/** Only a phone's bottom sheet can cover a star; the desktop card floats clear of the stars it names. */
function revealUnderSheet(unified: boolean | undefined, reveal: (nodeId: string) => void) {
  return unified === true ? undefined : reveal;
}

function DockPortal({ dock, tier }: { dock?: MapDockSlot; tier: MapZoomTier }) {
  return dock?.target ? createPortal(dock.render(tier), dock.target) : null;
}

/** Interactive Star Map: pan/pinch, wheel-zoom, auto-center and its controls: a top bar on desktop, a side rail elsewhere. */
export function StarMapCanvas(props: StarMapCanvasProps) {
  const {
    nodes,
    edges,
    currentLocationId,
    routeAnchorId,
    activeRoute,
    inspectedNodeId,
    activeTransit = null,
    probeMarkers = [],
    piratedEdgeIds = [],
    nodeTags,
    detail,
    autopylotFollowing = false,
    onNodeTap,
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
    handleWheel,
    hitSlopSize,
    projection,
    shipFocusStep,
    focusShip,
    fitChart,
    minZoom,
    focusSystem,
    revealNode,
    shouldIgnoreTap,
    showLabels,
    transform,
    viewportSize,
    zoomBy,
    zoomTo,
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
      frameSystemId,
      focusSystem,
      revealNode: revealUnderSheet(props.unifiedInteraction, revealNode),
      shouldIgnoreTap,
      handlePointerUp,
      onNodeTap,
      onBodyTap,
      onPortTap,
      onBackgroundTap,
    });

  const tier = mapZoomTier(transform.scale);
  const controls = {
    ...props,
    scale: transform.scale,
    minScale: minZoom,
    shipFocusStep,
    onFocusShip: focusShip,
    onZoom: zoomBy,
    onZoomTo: zoomTo,
    onFitChart: fitChart,
  };

  return (
    <div
      data-testid="star-map-canvas"
      data-low-zoom={tier === 'sector'}
      data-zoom-tier={tier}
      className="flex h-full min-h-0 w-full flex-1 touch-none flex-col overflow-hidden bg-space font-sans text-foreground select-none"
    >
      <MapCanvasBar {...controls} />
      <div className="flex min-h-0 flex-1">
        <div className="relative min-h-0 min-w-0 flex-1">
          <div
            ref={containerRef}
            data-testid="star-map-viewport"
            className="absolute inset-0"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handleViewportPointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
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
                transitReadout={props.transitReadout}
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
          {props.sheet ? (
            <div className="absolute inset-x-0 bottom-0 z-30">{props.sheet}</div>
          ) : null}
        </div>
        <MapCanvasRail {...controls} />
      </div>
      <DockPortal dock={dock} tier={tier} />
    </div>
  );
}
