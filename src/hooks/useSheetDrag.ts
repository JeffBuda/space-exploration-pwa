import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import {
  DETENT_DRAG_THRESHOLD_PX,
  nextDetentAfterDrag,
  type SelectionDetent,
} from '@/lib/sheetDetent';

export interface SheetDragOptions {
  detent: SelectionDetent;
  onDetentChange: (detent: SelectionDetent) => void;
  onClose: () => void;
}

export interface SheetDragHandlers {
  onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerUp: (event: ReactPointerEvent<HTMLElement>) => void;
  onPointerCancel: () => void;
}

export interface SheetDrag {
  readonly handlers: SheetDragHandlers;
  /** True once after a drag: the click that ends it must not also toggle the sheet. */
  readonly consumeDrag: () => boolean;
}

interface DragStart {
  readonly pointerId: number;
  readonly y: number;
}

/**
 * Drag the sheet's handle to open, fold or dismiss it. It reads only the pointer's travel when it
 * lifts, so there are no timers and nothing to tear down.
 */
export function useSheetDrag({ detent, onDetentChange, onClose }: SheetDragOptions): SheetDrag {
  const start = useRef<DragStart | null>(null);
  const dragged = useRef(false);

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    start.current = { pointerId: event.pointerId, y: event.clientY };
    dragged.current = false;
    if ('setPointerCapture' in event.currentTarget) {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
  };
  const onPointerUp = (event: ReactPointerEvent<HTMLElement>) => {
    const begun = start.current;
    start.current = null;
    if (begun?.pointerId !== event.pointerId) return;
    const dy = event.clientY - begun.y;
    if (Math.abs(dy) < DETENT_DRAG_THRESHOLD_PX) return;
    dragged.current = true;
    const outcome = nextDetentAfterDrag(detent, dy);
    if (outcome === 'closed') onClose();
    else onDetentChange(outcome);
  };
  const onPointerCancel = () => {
    start.current = null;
  };
  const consumeDrag = () => {
    const was = dragged.current;
    dragged.current = false;
    return was;
  };
  return { handlers: { onPointerDown, onPointerUp, onPointerCancel }, consumeDrag };
}
