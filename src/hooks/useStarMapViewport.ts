import { lookup } from '@/lib/records';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefCallback,
} from 'react';
import { GAME_CONSTANTS, lyToCanvasPx } from '@/engine/constants';
import type { StarNode, ViewportTransform } from '@/engine/mapTypes';
import { useMapPointerGestures } from '@/hooks/useMapPointerGestures';
import { useMapFocusRequest } from '@/hooks/useMapFocusRequest';
import { useNonPassiveWheel } from '@/hooks/useNonPassiveWheel';
import { revealOffset } from '@/lib/mapReveal';
import { MAP_ZOOM_TIER_START } from '@/lib/mapZoomTier';
import { centerOnPoint, focalPoint, shipFocusStepFor, type ShipFocusStep } from '@/lib/shipFocus';
import { useKeepShipCentred } from '@/hooks/useKeepShipCentred';
import { sheetWidthPx } from '@/lib/sheetDock';
import type { MapFocusRequest } from '@/lib/probeMapPoint';
import {
  clampZoom,
  createProjection,
  zoomAround,
  type MapPoint,
  type MapProjection,
} from '@/lib/mapProjection';

/** Options passed to the hook. */
export interface UseStarMapViewportOptions {
  /** Nodes to render on the map. */
  nodes: Record<string, StarNode>;
  /** The id of the current/active ship location. */
  currentLocationId: string;
  /** Bottom region (CSS px) occluded by an overlay (e.g. bottom drawer). Auto-fit
   *  centers content in the visible area above the inset. Defaults to 0. */
  insetBottomPx?: number;
  /** Canvas-px point to treat as the ship while it is mid-lane (interpolated along the
   *  active edge). When null/omitted the ship is the `currentLocationId` node. */
  shipFocus?: { x: number; y: number } | null;
  /** While true (AutoPylot is flying the ship) the view re-centers on the ship each time it arrives. */
  followShip?: boolean;
  /** A phase sheet covers the right edge: the visible map is the part left of it. */
  sheetDocked?: boolean;
  /** While set, the view frames this system at the deep tier on mount and whenever the id changes. */
  frameSystemId?: string | null;
  /** A one-shot request to centre on a point (such as a probe); each new `id` moves the view once. */
  focusRequest?: MapFocusRequest | null;
}

/** API surface returned by the hook. */
export interface StarMapViewportApi {
  /** Ref attached to the outer container div; it also binds the non-passive wheel-zoom listener. */
  containerRef: RefCallback<HTMLDivElement>;
  /** Current viewport size in CSS pixels (updated on ResizeObserver). */
  viewportSize: { width: number; height: number };
  /** Current pan/zoom transform. */
  transform: ViewportTransform;
  /** Screen projection: zoom spreads stars apart, glyphs keep a clamped screen size. */
  projection: MapProjection;
  /** Whether star-name labels are shown. */
  showLabels: boolean;
  /** Minimum touch target edge in screen px (never zoom-scaled). */
  hitSlopSize: number;
  /** What the ship-focus button does next: re-center, zoom to the system orbit, or nothing left to do. */
  shipFocusStep: ShipFocusStep;
  /** Take the next step toward the ship (see `shipFocusStep`). */
  focusShip: () => void;
  /** Zoom out until every known star is on screen, however far apart the map draws them. */
  fitChart: () => void;
  /** Lowest zoom the player can reach: never above `MIN_MAP_ZOOM`, and low enough to fit the whole known chart. */
  minZoom: number;
  /** Centre a system and zoom to the deep tier, where its bodies and moons are tappable. */
  focusSystem: (nodeId: string) => void;
  /** Pan a star out from under the selection sheet that opens over the map's bottom edge. */
  revealNode: (nodeId: string) => void;
  /** Multiply the zoom by `factor` (clamped to min/max) around `anchor` (container px);
   *  defaults to the focal point, where "Center on ship" puts the ship. */
  zoomBy: (factor: number, anchor?: MapPoint) => void;
  /** Zoom to `scale` (clamped to min/max) around the focal point, so a centred ship stays centred. */
  zoomTo: (scale: number) => void;
  /** Pointer down handler — start panning / pinch. */
  handlePointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void;
  /** Pointer move handler — pan or pinch. */
  handlePointerMove: (e: ReactPointerEvent<HTMLDivElement>) => void;
  /** Pointer up / cancel handler. */
  handlePointerUp: (e: ReactPointerEvent<HTMLDivElement>) => void;
  /** True when the pointer moved more than the tap threshold (pan gesture). */
  shouldIgnoreTap: () => boolean;
}

/** Initial viewport size used before the container is measured. */
const INITIAL_VIEWPORT_SIZE = { width: 390, height: 560 };
/** Extra auto-fit margin so star labels (half-width / below the core) are never clipped. */
const FIT_LABEL_ALLOWANCE_PX = { x: 64, y: 56 } as const;

/** Bounding box of the known stars, used to fit the opening view. */
interface WorldBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function computeWorldBounds(nodes: Record<string, StarNode>): WorldBounds {
  const list = Object.values(nodes);
  if (list.length === 0) return { minX: -200, maxX: 200, minY: -200, maxY: 200 };
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const n of list) {
    const px = lyToCanvasPx(n.x);
    const py = lyToCanvasPx(n.y);
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  }
  return { minX, maxX, minY, maxY };
}

interface Point {
  x: number;
  y: number;
}

interface ViewportSize {
  width: number;
  height: number;
}

/** The zoom at which the whole cluster just fits inside the viewport, label margins included. */
function fitScaleFor(bounds: WorldBounds, size: ViewportSize): number {
  const pad = GAME_CONSTANTS.FIT_VIEWPORT_PADDING_PX;
  const availW = Math.max(1, size.width - (pad + FIT_LABEL_ALLOWANCE_PX.x) * 2);
  const availH = Math.max(1, size.height - (pad + FIT_LABEL_ALLOWANCE_PX.y) * 2);
  const spanX = Math.max(1, bounds.maxX - bounds.minX);
  const spanY = Math.max(1, bounds.maxY - bounds.minY);
  return Math.min(availW / spanX, availH / spanY);
}

/**
 * The widest view the player can zoom out to. A fixed floor cannot know how far apart the
 * systems are drawn, so it yields to the zoom that fits every known system.
 */
function zoomFloorFor(bounds: WorldBounds, size: ViewportSize): number {
  return Math.min(GAME_CONSTANTS.MIN_MAP_ZOOM, fitScaleFor(bounds, size));
}

/**
 * Compute a transform that fits the whole cluster inside the viewport,
 * centered on the cluster's bounding-box center, with uniform padding.
 */
function computeFitTransform(
  bounds: WorldBounds,
  size: ViewportSize,
  minZoom: number = GAME_CONSTANTS.MAP_FIT_MIN_ZOOM
): ViewportTransform {
  const fitScale = fitScaleFor(bounds, size);
  const scale = Math.min(Math.max(fitScale, minZoom), GAME_CONSTANTS.MAP_FIT_MAX_ZOOM);
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const centerY = (bounds.minY + bounds.maxY) / 2;
  return {
    x: size.width / 2 - centerX * scale,
    y: size.height / 2 - centerY * scale,
    scale,
  };
}

function systemPoint(nodes: Record<string, StarNode>, id: string | null | undefined): Point | null {
  const node = id ? lookup(nodes, id) : undefined;
  return node ? { x: lyToCanvasPx(node.x), y: lyToCanvasPx(node.y) } : null;
}

/** Keep the zoom inside its limits. The pan is never limited: space has no edge. */
function clampScale(
  next: ViewportTransform,
  minZoom: number = GAME_CONSTANTS.MIN_MAP_ZOOM
): ViewportTransform {
  return { x: next.x, y: next.y, scale: clampZoom(next.scale, minZoom) };
}

/**
 * The framing before the player touches the map: the whole cluster fitted, or, with a sheet
 * docked over the right edge, the ship's system centred in the part still visible.
 */
function defaultFraming(
  bounds: WorldBounds,
  size: ViewportSize,
  focus: Point | null,
  sheetDocked: boolean
): ViewportTransform {
  const fit = computeFitTransform(bounds, size);
  const framed = sheetDocked && focus ? centerOnPoint(focus, fit.scale, size) : fit;
  return clampScale(framed);
}

/** Centres `focus` at least at the deep tier, where a system's bodies and moons are tappable. */
function deepFraming(focus: Point, scale: number, size: ViewportSize): ViewportTransform {
  return clampScale(centerOnPoint(focus, Math.max(scale, MAP_ZOOM_TIER_START.deep), size));
}

/** Centres a point the player asked to see, at navigation zoom or closer so its label reads. */
function focusFraming(
  point: Point,
  scale: number,
  size: ViewportSize,
  minZoom: number
): ViewportTransform {
  return clampScale(centerOnPoint(point, Math.max(scale, MAP_ZOOM_TIER_START.nav), size), minZoom);
}

/**
 * Interactive Star Map viewport: pan / pinch-to-zoom (the pan is unbounded),
 * initial auto-centering on the ship, and a zoom-aware screen projection. Zoom moves
 * the stars apart; glyph sizes and touch hitboxes stay in screen pixels.
 */
export function useStarMapViewport({
  nodes,
  currentLocationId,
  insetBottomPx = 0,
  shipFocus = null,
  followShip = false,
  sheetDocked = false,
  frameSystemId = null,
  focusRequest,
}: UseStarMapViewportOptions): StarMapViewportApi {
  const containerEl = useRef<HTMLDivElement>(null);
  const [viewportSize, setViewportSize] = useState(INITIAL_VIEWPORT_SIZE);

  // ── World bounds ───────────────────────────────────────────────────────
  const worldBounds = useMemo(() => computeWorldBounds(nodes), [nodes]);

  const insetBottom = insetBottomPx;
  const initialViewportHeight = INITIAL_VIEWPORT_SIZE.height - insetBottom;
  const insetRight = sheetDocked ? sheetWidthPx(viewportSize.width) : 0;
  const visibleSize = useMemo(
    () => ({ width: viewportSize.width - insetRight, height: viewportSize.height - insetBottom }),
    [viewportSize, insetRight, insetBottom]
  );

  const minZoom = useMemo(() => zoomFloorFor(worldBounds, visibleSize), [worldBounds, visibleSize]);

  const [transform, setTransform] = useState<ViewportTransform>(() => {
    const size = { width: INITIAL_VIEWPORT_SIZE.width, height: initialViewportHeight };
    const framed = systemPoint(nodes, frameSystemId);
    return framed ? deepFraming(framed, 0, size) : computeFitTransform(worldBounds, size);
  });

  const hasInitializedCenter = useRef(false);
  // Once the player pans or zooms, a sheet opening or closing no longer reframes the map.
  const [userMoved, setUserMoved] = useState(false);
  const shipPoint = useMemo(() => {
    const node = lookup(nodes, currentLocationId);
    return shipFocus ?? (node ? { x: lyToCanvasPx(node.x), y: lyToCanvasPx(node.y) } : null);
  }, [nodes, currentLocationId, shipFocus]);
  useKeepShipCentred(transform, shipPoint, visibleSize, setTransform);
  const [dockedSeen, setDockedSeen] = useState(sheetDocked);
  if (dockedSeen !== sheetDocked) {
    setDockedSeen(sheetDocked);
    if (!userMoved) setTransform(defaultFraming(worldBounds, visibleSize, shipPoint, sheetDocked));
  }
  // Read inside the (rarely re-armed) ResizeObserver effect without re-subscribing every tick.
  const shipFocusRef = useRef(shipFocus);
  const frameSystemIdRef = useRef(frameSystemId);
  useEffect(() => {
    shipFocusRef.current = shipFocus;
    frameSystemIdRef.current = frameSystemId;
  }, [shipFocus, frameSystemId]);

  // ── Re-center on ship ──────────────────────────────────────────────────
  const recenterOnShip = useCallback(() => {
    if (!shipPoint) return;
    setTransform(clampScale(centerOnPoint(shipPoint, transform.scale, visibleSize), minZoom));
  }, [shipPoint, visibleSize, transform, minZoom]);

  const fitChart = useCallback(() => {
    setUserMoved(true);
    setTransform(clampScale(computeFitTransform(worldBounds, visibleSize, minZoom), minZoom));
  }, [worldBounds, visibleSize, minZoom]);

  // Re-centers when the ship arrives somewhere or AutoPylot starts following, never on a pan/zoom.
  // Adjusted during render (no effect) so the view moves with the same render that shows the arrival.
  const [followed, setFollowed] = useState({
    locationId: currentLocationId,
    following: followShip,
  });
  if (followed.locationId !== currentLocationId || followed.following !== followShip) {
    setFollowed({ locationId: currentLocationId, following: followShip });
    if (followShip) recenterOnShip();
  }

  const focusSystem = useCallback(
    (nodeId: string) => {
      const focus = systemPoint(nodes, nodeId);
      if (focus) setTransform(deepFraming(focus, transform.scale, visibleSize));
    },
    [nodes, transform.scale, visibleSize]
  );

  const revealNode = useCallback(
    (nodeId: string) => {
      const point = systemPoint(nodes, nodeId);
      if (!point) return;
      const lift = revealOffset(transform.y + point.y * transform.scale, visibleSize.height);
      if (lift === 0) return;
      setUserMoved(true);
      setTransform((t) => ({ ...t, y: t.y + lift }));
    },
    [nodes, transform, visibleSize.height]
  );

  const shipFocusStep = useMemo(() => {
    const centred = shipPoint ? centerOnPoint(shipPoint, transform.scale, visibleSize) : null;
    return shipFocusStepFor(transform, centred, shipFocus === null);
  }, [transform, shipPoint, visibleSize, shipFocus]);

  const focusShip = useCallback(() => {
    if (shipFocusStep === 'recenter') recenterOnShip();
    else if (shipFocusStep === 'orbit') focusSystem(currentLocationId);
  }, [shipFocusStep, recenterOnShip, focusSystem, currentLocationId]);

  // Arriving at (or returning to) a system frames it, in the render that shows the new place.
  const [framedId, setFramedId] = useState(frameSystemId);
  if (framedId !== frameSystemId) {
    setFramedId(frameSystemId);
    const focus = systemPoint(nodes, frameSystemId);
    if (focus) setTransform(deepFraming(focus, transform.scale, visibleSize));
  }

  useMapFocusRequest(focusRequest, (point) => {
    setUserMoved(true);
    setTransform(focusFraming(point, transform.scale, visibleSize, minZoom));
  });

  const zoomWith = useCallback(
    (nextScale: (scale: number) => number, anchor?: MapPoint) => {
      setUserMoved(true);
      setTransform((t) =>
        zoomAround(t, nextScale(t.scale), anchor ?? focalPoint(visibleSize), minZoom)
      );
    },
    [visibleSize, minZoom]
  );
  const zoomBy = useCallback(
    (factor: number, anchor?: MapPoint) => {
      zoomWith((scale) => scale * factor, anchor);
    },
    [zoomWith]
  );
  const zoomTo = useCallback(
    (scale: number) => {
      zoomWith(() => scale);
    },
    [zoomWith]
  );

  const localPoint = useCallback((clientX: number, clientY: number): MapPoint => {
    const rect = containerEl.current?.getBoundingClientRect();
    return { x: clientX - (rect?.left ?? 0), y: clientY - (rect?.top ?? 0) };
  }, []);

  const handleWheel = useCallback(
    (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 1 / GAME_CONSTANTS.MAP_ZOOM_STEP : GAME_CONSTANTS.MAP_ZOOM_STEP;
      zoomBy(factor, localPoint(e.clientX, e.clientY));
    },
    [zoomBy, localPoint]
  );
  const containerRef = useNonPassiveWheel(containerEl, handleWheel);

  // ── Re-fit when scanning reveals new systems ────────────────────────────
  // Fog of war grows the known cluster (e.g. after a System Scan); re-arm the
  // auto-fit so the newly revealed systems are brought into view.
  const nodeCount = Object.keys(nodes).length;
  const lastNodeCount = useRef(nodeCount);
  useEffect(() => {
    if (lastNodeCount.current === nodeCount) return;
    lastNodeCount.current = nodeCount;
    hasInitializedCenter.current = false;
  }, [nodeCount]);

  // ── ResizeObserver: measure container + initial centering ───────────────
  useEffect(() => {
    const el = containerEl.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry.contentRect.width > 0 && entry.contentRect.height > 0) {
        setViewportSize({
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        });
      }
      if (!hasInitializedCenter.current) {
        hasInitializedCenter.current = true;
        const size = {
          width:
            entry.contentRect.width - (sheetDocked ? sheetWidthPx(entry.contentRect.width) : 0),
          height: entry.contentRect.height - insetBottom,
        };
        const focus = shipFocusRef.current;
        const shipAt = systemPoint(nodes, currentLocationId);
        const framed = systemPoint(nodes, frameSystemIdRef.current);
        // Mid-lane: open framed on the moving ship rather than the whole cluster.
        if (framed) setTransform(deepFraming(framed, 0, size));
        else if (focus) {
          setTransform(centerOnPoint(focus, computeFitTransform(worldBounds, size).scale, size));
        } else setTransform(defaultFraming(worldBounds, size, shipAt, sheetDocked));
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [nodes, currentLocationId, worldBounds, insetBottom, sheetDocked]);

  // ── Derived display values ─────────────────────────────────────────────
  // Labels are always shown per design requirement — each node displays its system name.
  const showLabels = true;
  // Hit targets live in screen space (the map is projected, not scaled), so they stay >= 44px.
  const hitSlopSize = GAME_CONSTANTS.MIN_TOUCH_TARGET_PX;
  const projection = useMemo(() => createProjection(transform), [transform]);

  // ── Pointer handlers ───────────────────────────────────────────────────
  const onPan = useCallback(
    (dx: number, dy: number) =>
      setTransform((t) => clampScale({ ...t, x: t.x + dx, y: t.y + dy }, minZoom)),
    [minZoom]
  );
  const onPinch = useCallback(
    (factor: number, anchor: MapPoint) =>
      setTransform((t) => zoomAround(t, t.scale * factor, anchor, minZoom)),
    [minZoom]
  );
  const onMoved = useCallback(() => setUserMoved(true), []);
  const gestures = useMapPointerGestures({ localPoint, onPan, onPinch, onMoved });

  return {
    containerRef,
    viewportSize,
    transform,
    projection,
    showLabels,
    hitSlopSize,
    shipFocusStep,
    focusShip,
    fitChart,
    minZoom,
    focusSystem,
    revealNode,
    zoomBy,
    zoomTo,
    ...gestures,
  };
}
