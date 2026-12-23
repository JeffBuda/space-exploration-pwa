import { lookup } from '@/lib/records';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import { GAME_CONSTANTS, lyToCanvasPx } from '@/engine/constants';
import type { StarNode, ViewportTransform } from '@/engine/mapTypes';
import { MAP_ZOOM_TIER_START } from '@/lib/mapZoomTier';
import { sheetWidthPx } from '@/lib/sheetDock';
import {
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
   *  centers content in the visible area above the inset and pan clamps so content
   *  stays reachable. Defaults to 0. */
  insetBottomPx?: number;
  /** Canvas-px point to treat as the ship while it is mid-lane (interpolated along the
   *  active edge). When null/omitted the ship is the `currentLocationId` node. */
  shipFocus?: { x: number; y: number } | null;
  /** While true (AutoPylot is flying the ship) the view re-centers on the ship each time it arrives. */
  followShip?: boolean;
  /** A phase sheet covers the right edge: the visible map is the part left of it. */
  sheetDocked?: boolean;
}

/** API surface returned by the hook. */
export interface StarMapViewportApi {
  /** Ref attached to the outer container div. */
  containerRef: RefObject<HTMLDivElement | null>;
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
  /** Re-center the viewport on the ship. */
  recenterOnShip: () => void;
  /** Centre a system and zoom to the deep tier, where its bodies and moons are tappable. */
  focusSystem: (nodeId: string) => void;
  /** Multiply the zoom by `factor` (clamped to min/max) around `anchor` (container px);
   *  defaults to the centre of the visible map area. */
  zoomBy: (factor: number, anchor?: MapPoint) => void;
  /** Container-local point under a pointer / wheel event (for cursor-anchored zoom). */
  localPoint: (clientX: number, clientY: number) => MapPoint;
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
const TAP_TOLERANCE_PX = 8;
/** Extra auto-fit margin so star labels (half-width / below the core) are never clipped. */
const FIT_LABEL_ALLOWANCE_PX = { x: 64, y: 56 } as const;

/** Simple bounds for clamping panning. */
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

/**
 * Compute a transform that fits the whole cluster inside the viewport,
 * centered on the cluster's bounding-box center, with uniform padding.
 */
function computeFitTransform(bounds: WorldBounds, size: ViewportSize): ViewportTransform {
  const pad = GAME_CONSTANTS.FIT_VIEWPORT_PADDING_PX;
  const availW = Math.max(1, size.width - (pad + FIT_LABEL_ALLOWANCE_PX.x) * 2);
  const availH = Math.max(1, size.height - (pad + FIT_LABEL_ALLOWANCE_PX.y) * 2);
  const spanX = Math.max(1, bounds.maxX - bounds.minX);
  const spanY = Math.max(1, bounds.maxY - bounds.minY);
  const fitScale = Math.min(availW / spanX, availH / spanY);
  const scale = Math.min(
    Math.max(fitScale, GAME_CONSTANTS.MAP_FIT_MIN_ZOOM),
    GAME_CONSTANTS.MAP_FIT_MAX_ZOOM
  );
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const centerY = (bounds.minY + bounds.maxY) / 2;
  return {
    x: size.width / 2 - centerX * scale,
    y: size.height / 2 - centerY * scale,
    scale,
  };
}

/** Clamp a transform so the world stays reachable inside the visible viewport (`size`, insets removed). */
function clampToPanBounds(
  next: ViewportTransform,
  size: ViewportSize,
  bounds: WorldBounds
): ViewportTransform {
  const scale = Math.min(
    Math.max(next.scale, GAME_CONSTANTS.MIN_MAP_ZOOM),
    GAME_CONSTANTS.MAX_MAP_ZOOM
  );
  const pad = GAME_CONSTANTS.PAN_PADDING_PX;
  const minTranslateX = size.width - pad - bounds.maxX * scale;
  const maxTranslateX = pad - bounds.minX * scale;
  const minTranslateY = size.height - pad - bounds.maxY * scale;
  const maxTranslateY = pad - bounds.minY * scale;

  const x =
    minTranslateX <= maxTranslateX
      ? Math.min(Math.max(next.x, minTranslateX), maxTranslateX)
      : (minTranslateX + maxTranslateX) / 2;
  const y =
    minTranslateY <= maxTranslateY
      ? Math.min(Math.max(next.y, minTranslateY), maxTranslateY)
      : (minTranslateY + maxTranslateY) / 2;

  return { x, y, scale };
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
  return clampToPanBounds(framed, size, bounds);
}

/** Transform that puts canvas point `focus` at the horizontal centre / 45% height of the viewport. */
function centerOnPoint(focus: Point, scale: number, size: ViewportSize): ViewportTransform {
  return { x: size.width / 2 - focus.x * scale, y: size.height * 0.45 - focus.y * scale, scale };
}

/**
 * Interactive Star Map viewport: pan / pinch-to-zoom, bounding-box clamp,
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
}: UseStarMapViewportOptions): StarMapViewportApi {
  const containerRef = useRef<HTMLDivElement>(null);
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

  const [transform, setTransform] = useState<ViewportTransform>(() =>
    computeFitTransform(worldBounds, {
      width: INITIAL_VIEWPORT_SIZE.width,
      height: initialViewportHeight,
    })
  );

  const hasInitializedCenter = useRef(false);
  // Once the player pans or zooms, a sheet opening or closing no longer reframes the map.
  const [userMoved, setUserMoved] = useState(false);
  const shipPoint = useMemo(() => {
    const node = lookup(nodes, currentLocationId);
    return shipFocus ?? (node ? { x: lyToCanvasPx(node.x), y: lyToCanvasPx(node.y) } : null);
  }, [nodes, currentLocationId, shipFocus]);
  const [dockedSeen, setDockedSeen] = useState(sheetDocked);
  if (dockedSeen !== sheetDocked) {
    setDockedSeen(sheetDocked);
    if (!userMoved) setTransform(defaultFraming(worldBounds, visibleSize, shipPoint, sheetDocked));
  }
  // Read inside the (rarely re-armed) ResizeObserver effect without re-subscribing every tick.
  const shipFocusRef = useRef(shipFocus);
  useEffect(() => {
    shipFocusRef.current = shipFocus;
  }, [shipFocus]);
  const activePointers = useRef(new Map<number, { x: number; y: number }>());
  const capturedPointers = useRef(new Set<number>());
  const lastPinchDist = useRef<number | null>(null);
  const pointerMovedDistance = useRef<number>(0);

  // ── Clamp transform within pan bounds ───────────────────────────────────
  const clampTransform = useCallback(
    (next: ViewportTransform): ViewportTransform =>
      clampToPanBounds(next, visibleSize, worldBounds),
    [visibleSize, worldBounds]
  );

  // ── Re-center on ship ──────────────────────────────────────────────────
  const recenterOnShip = useCallback(() => {
    if (!shipPoint) return;
    setTransform(clampTransform(centerOnPoint(shipPoint, transform.scale, visibleSize)));
  }, [shipPoint, visibleSize, transform, clampTransform]);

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
      const node = lookup(nodes, nodeId);
      if (!node) return;
      const focus = { x: lyToCanvasPx(node.x), y: lyToCanvasPx(node.y) };
      const scale = Math.max(transform.scale, MAP_ZOOM_TIER_START.deep);
      setTransform(clampTransform(centerOnPoint(focus, scale, visibleSize)));
    },
    [nodes, transform.scale, visibleSize, clampTransform]
  );

  const zoomBy = useCallback(
    (factor: number, anchor?: MapPoint) => {
      const center = { x: visibleSize.width / 2, y: visibleSize.height / 2 };
      setUserMoved(true);
      setTransform((t) => clampTransform(zoomAround(t, t.scale * factor, anchor ?? center)));
    },
    [clampTransform, visibleSize]
  );

  const localPoint = useCallback((clientX: number, clientY: number): MapPoint => {
    const rect = containerRef.current?.getBoundingClientRect();
    return { x: clientX - (rect?.left ?? 0), y: clientY - (rect?.top ?? 0) };
  }, []);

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
    const el = containerRef.current;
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
        const shipNode = lookup(nodes, currentLocationId);
        const shipAt = shipNode
          ? { x: lyToCanvasPx(shipNode.x), y: lyToCanvasPx(shipNode.y) }
          : null;
        // Mid-lane: open framed on the moving ship rather than the whole cluster.
        setTransform(
          focus
            ? clampToPanBounds(
                centerOnPoint(focus, computeFitTransform(worldBounds, size).scale, size),
                size,
                worldBounds
              )
            : defaultFraming(worldBounds, size, shipAt, sheetDocked)
        );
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
  const handlePointerDown = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    pointerMovedDistance.current = 0;
  }, []);

  const handlePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!activePointers.current.has(e.pointerId)) return;
      const prev = activePointers.current.get(e.pointerId);
      if (!prev) return;
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      pointerMovedDistance.current += Math.hypot(dx, dy);
      activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

      // Capture the pointer only once a real pan/pinch gesture is detected.
      // Capturing on pointerdown would redirect the synthesized `click` to the
      // container and prevent node taps from selecting a system.
      if (
        pointerMovedDistance.current > TAP_TOLERANCE_PX &&
        !capturedPointers.current.has(e.pointerId)
      ) {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        capturedPointers.current.add(e.pointerId);
      }

      if (pointerMovedDistance.current > TAP_TOLERANCE_PX) setUserMoved(true);
      if (activePointers.current.size === 1) {
        setTransform((t) => clampTransform({ ...t, x: t.x + dx, y: t.y + dy }));
      } else if (activePointers.current.size === 2) {
        const pts = Array.from(activePointers.current.values());
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (lastPinchDist.current !== null && lastPinchDist.current > 0) {
          const factor = dist / lastPinchDist.current;
          const mid = localPoint((pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2);
          setTransform((t) => clampTransform(zoomAround(t, t.scale * factor, mid)));
        }
        lastPinchDist.current = dist;
      }
    },
    [clampTransform, localPoint]
  );

  const handlePointerUp = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    activePointers.current.delete(e.pointerId);
    capturedPointers.current.delete(e.pointerId);
    if (activePointers.current.size < 2) {
      lastPinchDist.current = null;
    }
  }, []);

  const shouldIgnoreTap = useCallback(() => pointerMovedDistance.current > TAP_TOLERANCE_PX, []);

  return {
    containerRef,
    viewportSize,
    transform,
    projection,
    showLabels,
    hitSlopSize,
    recenterOnShip,
    focusSystem,
    zoomBy,
    localPoint,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    shouldIgnoreTap,
  };
}
