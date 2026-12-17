import { useEffect, useRef, useState, type PointerEvent, type WheelEvent } from 'react';

export const MIN_ZOOM = 0.6;
export const MAX_ZOOM = 2.5;
const ZOOM_STEP = 1.25;
const DRAG_THRESHOLD_PX = 4;

interface Point {
  readonly x: number;
  readonly y: number;
}

interface ViewState {
  readonly zoom: number;
  readonly x: number;
  readonly y: number;
}

type Gesture =
  | { readonly mode: 'pending' | 'pan'; readonly start: Point; readonly origin: ViewState }
  | { readonly mode: 'pinch'; readonly startDistance: number; readonly origin: ViewState };

export interface OrbitViewport {
  readonly zoom: number;
  readonly panX: number;
  readonly panY: number;
  readonly canZoomIn: boolean;
  readonly canZoomOut: boolean;
  readonly zoomIn: () => void;
  readonly zoomOut: () => void;
  readonly reset: () => void;
  readonly handlers: {
    readonly onPointerDown: (e: PointerEvent<SVGSVGElement>) => void;
    readonly onPointerMove: (e: PointerEvent<SVGSVGElement>) => void;
    readonly onPointerUp: (e: PointerEvent<SVGSVGElement>) => void;
    readonly onPointerCancel: (e: PointerEvent<SVGSVGElement>) => void;
    readonly onWheel: (e: WheelEvent<SVGSVGElement>) => void;
  };
}

const HOME: ViewState = { zoom: 1, x: 0, y: 0 };

/** Optional limits for a diagram larger than the viewBox (layout units). */
export interface OrbitViewportLimits {
  /** Farthest content from the centre; panning can reach it. Defaults to half the view width. */
  readonly contentRadius?: number;
  /** Zoom-out floor; defaults to `MIN_ZOOM`. */
  readonly minZoom?: number;
}

function clampZoom(z: number, minZoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(minZoom, z));
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Presentation-only zoom/pan state for the Orbit View. Supports two-finger pinch,
 * single-pointer drag-to-pan (only after a small movement threshold, so taps on
 * bodies still register), mouse wheel, and button-driven zoom. `viewWidth` is the
 * SVG viewBox width, used to convert screen pixels into viewBox units for panning.
 */
export function useOrbitViewport(
  viewWidth: number,
  initialZoom = 1,
  limits: OrbitViewportLimits = {}
): OrbitViewport {
  const minZoom = limits.minZoom ?? MIN_ZOOM;
  const contentRadius = Math.max(viewWidth / 2, limits.contentRadius ?? 0);
  const start: ViewState = { ...HOME, zoom: clampZoom(initialZoom, minZoom) };
  const [view, setView] = useState<ViewState>(start);
  const viewRef = useRef<ViewState>(start);
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<Gesture | null>(null);

  const commit = (next: ViewState) => {
    const limit = contentRadius * next.zoom;
    const bounded = {
      zoom: clampZoom(next.zoom, minZoom),
      x: Math.max(-limit, Math.min(limit, next.x)),
      y: Math.max(-limit, Math.min(limit, next.y)),
    };
    viewRef.current = bounded;
    setView(bounded);
  };
  const zoomBy = (factor: number) =>
    commit({ ...viewRef.current, zoom: viewRef.current.zoom * factor });

  const beginSingle = (start: Point) => {
    gesture.current = { mode: 'pending', start, origin: viewRef.current };
  };

  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointers.current.values()];
    if (pts.length === 2) {
      gesture.current = {
        mode: 'pinch',
        startDistance: Math.max(1, distance(pts[0], pts[1])),
        origin: viewRef.current,
      };
    } else if (pts.length === 1) {
      beginSingle(pts[0]);
    }
  };

  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    const point = { x: e.clientX, y: e.clientY };
    pointers.current.set(e.pointerId, point);
    const g = gesture.current;
    if (!g) return;
    if (g.mode === 'pinch') {
      const pts = [...pointers.current.values()];
      if (pts.length >= 2) {
        commit({ ...g.origin, zoom: g.origin.zoom * (distance(pts[0], pts[1]) / g.startDistance) });
      }
      return;
    }
    const moved = distance(point, g.start);
    if (g.mode === 'pending' && moved < DRAG_THRESHOLD_PX) return;
    if (g.mode === 'pending') {
      gesture.current = { ...g, mode: 'pan' };
      // jsdom (unit tests) has no pointer-capture API.
      if ('setPointerCapture' in e.currentTarget) e.currentTarget.setPointerCapture(e.pointerId);
    }
    const width = e.currentTarget.getBoundingClientRect().width;
    const unitsPerPx = width > 0 ? viewWidth / width : 1;
    commit({
      zoom: g.origin.zoom,
      x: g.origin.x + (point.x - g.start.x) * unitsPerPx,
      y: g.origin.y + (point.y - g.start.y) * unitsPerPx,
    });
  };

  const onPointerEnd = (e: PointerEvent<SVGSVGElement>) => {
    pointers.current.delete(e.pointerId);
    const remaining = [...pointers.current.values()];
    if (remaining.length === 1) beginSingle(remaining[0]);
    else if (remaining.length === 0) gesture.current = null;
  };

  const onWheel = (e: WheelEvent<SVGSVGElement>) =>
    zoomBy(e.deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP);

  return {
    zoom: view.zoom,
    panX: view.x,
    panY: view.y,
    canZoomIn: view.zoom < MAX_ZOOM,
    canZoomOut: view.zoom > minZoom,
    zoomIn: () => zoomBy(ZOOM_STEP),
    zoomOut: () => zoomBy(1 / ZOOM_STEP),
    reset: () => commit(start),
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: onPointerEnd,
      onPointerCancel: onPointerEnd,
      onWheel,
    },
  };
}

/**
 * Rendered CSS pixels per viewBox unit for an SVG element (1 until it is measured
 * or when ResizeObserver is unavailable). Lets the Orbit View size touch targets
 * in real pixels regardless of the width the diagram is laid out at.
 */
export function useRenderedScale(svg: SVGSVGElement | null, viewWidth: number): number {
  const [pxPerUnit, setPxPerUnit] = useState(1);
  useEffect(() => {
    if (!svg || typeof ResizeObserver === 'undefined') return undefined;
    const measure = () => {
      const width = svg.getBoundingClientRect().width;
      if (width > 0) setPxPerUnit(width / viewWidth);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(svg);
    return () => observer.disconnect();
  }, [svg, viewWidth]);
  return pxPerUnit;
}
