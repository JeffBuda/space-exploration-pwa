import { useCallback, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import type { MapPoint } from '@/lib/mapProjection';

const TAP_TOLERANCE_PX = 8;

interface PointerPosition {
  x: number;
  y: number;
}

/** What a finished gesture step asks of the viewport; the hook owns no map state. */
export interface MapGestureTargets {
  /** Container-relative position of a client point. */
  localPoint: (clientX: number, clientY: number) => MapPoint;
  /** One finger dragged the map by (dx, dy) screen px. */
  onPan: (dx: number, dy: number) => void;
  /** Two fingers changed their spread by `factor`, around `anchor`. */
  onPinch: (factor: number, anchor: MapPoint) => void;
  /** The pointer travelled past the tap tolerance: the view is now the player's own. */
  onMoved: () => void;
}

export interface MapPointerGestures {
  handlePointerDown: (e: ReactPointerEvent<HTMLDivElement>) => void;
  handlePointerMove: (e: ReactPointerEvent<HTMLDivElement>) => void;
  handlePointerUp: (e: ReactPointerEvent<HTMLDivElement>) => void;
  /** True when the pointer moved more than the tap threshold (pan gesture). */
  shouldIgnoreTap: () => boolean;
}

/** One-finger pan and two-finger pinch over the map container, with tap-versus-drag detection. */
export function useMapPointerGestures({
  localPoint,
  onPan,
  onPinch,
  onMoved,
}: MapGestureTargets): MapPointerGestures {
  const activePointers = useRef(new Map<number, PointerPosition>());
  const capturedPointers = useRef(new Set<number>());
  const lastPinchDist = useRef<number | null>(null);
  const pointerMovedDistance = useRef<number>(0);

  const handlePointerDown = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    pointerMovedDistance.current = 0;
  }, []);

  const handlePointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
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

      if (pointerMovedDistance.current > TAP_TOLERANCE_PX) onMoved();
      if (activePointers.current.size === 1) {
        onPan(dx, dy);
      } else if (activePointers.current.size === 2) {
        const pts = Array.from(activePointers.current.values());
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (lastPinchDist.current !== null && lastPinchDist.current > 0) {
          const mid = localPoint((pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2);
          onPinch(dist / lastPinchDist.current, mid);
        }
        lastPinchDist.current = dist;
      }
    },
    [localPoint, onPan, onPinch, onMoved]
  );

  const handlePointerUp = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    activePointers.current.delete(e.pointerId);
    capturedPointers.current.delete(e.pointerId);
    if (activePointers.current.size < 2) {
      lastPinchDist.current = null;
    }
  }, []);

  const shouldIgnoreTap = useCallback(() => pointerMovedDistance.current > TAP_TOLERANCE_PX, []);

  return { handlePointerDown, handlePointerMove, handlePointerUp, shouldIgnoreTap };
}
