import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { DETENT_DRAG_THRESHOLD_PX } from '@/lib/sheetDetent';

/** Pointer handlers for the part of a sheet that can be dragged up or down. */
export interface SheetDragProps {
  readonly onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
  readonly onPointerMove: (event: ReactPointerEvent<HTMLElement>) => void;
  readonly onPointerUp: (event: ReactPointerEvent<HTMLElement>) => void;
  readonly onPointerCancel: (event: ReactPointerEvent<HTMLElement>) => void;
}

export interface SheetDrag {
  readonly dragProps: SheetDragProps;
  /** True once, right after a drag ended: the click that follows it is not a tap and is ignored. */
  readonly consumeDrag: () => boolean;
}

interface DragStart {
  readonly pointerId: number;
  readonly y: number;
}

/**
 * Turns a vertical pointer drag into one `onDragEnd(deltaY)` (down is positive). It captures the
 * pointer only once the movement passes the tap threshold, so a tap on a button inside the dragged
 * area still reaches the button. It keeps no timers and moves nothing itself.
 */
export function useSheetDrag(onDragEnd: (deltaY: number) => void): SheetDrag {
  const start = useRef<DragStart | null>(null);
  const dragged = useRef(false);

  const deltaOf = (event: ReactPointerEvent<HTMLElement>): number | null =>
    start.current?.pointerId === event.pointerId ? event.clientY - start.current.y : null;

  const dragProps: SheetDragProps = {
    onPointerDown: (event) => {
      dragged.current = false;
      start.current = { pointerId: event.pointerId, y: event.clientY };
    },
    onPointerMove: (event) => {
      const delta = deltaOf(event);
      if (delta === null || Math.abs(delta) < DETENT_DRAG_THRESHOLD_PX || dragged.current) return;
      dragged.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerUp: (event) => {
      const delta = deltaOf(event);
      start.current = null;
      if (delta !== null && dragged.current) onDragEnd(delta);
    },
    onPointerCancel: () => {
      start.current = null;
      dragged.current = false;
    },
  };

  const consumeDrag = () => {
    const was = dragged.current;
    dragged.current = false;
    return was;
  };
  return { dragProps, consumeDrag };
}
