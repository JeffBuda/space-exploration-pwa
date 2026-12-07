import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { drawerHeightFromDrag } from '@/lib/desktopPrefs';

export interface GripperDragOptions {
  /** Current height in px; read when a drag starts. */
  heightPx: number;
  /** Room available right now; the drag is clamped to it. Read on every move. */
  getMaxPx: () => number;
  onChange: (heightPx: number) => void;
}

export interface GripperDrag {
  dragging: boolean;
  onPointerDown: (event: PointerEvent<HTMLElement>) => void;
}

/**
 * Vertical drag-to-resize for the docked console. Listens on `window` so the drag survives
 * leaving the 8px gripper (and crossing the star map canvas); every listener and the temporary
 * body styles are removed on pointer-up, pointer-cancel and unmount.
 */
export function useGripperDrag(options: GripperDragOptions): GripperDrag {
  const [dragging, setDragging] = useState(false);
  const latest = useRef(options);
  const teardown = useRef<(() => void) | null>(null);
  useEffect(() => {
    latest.current = options;
  });
  useEffect(() => () => teardown.current?.(), []);

  const onPointerDown = useCallback((event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    // Stops WebKit/Blink starting a text selection that would swallow the remaining moves.
    event.preventDefault();
    const startY = event.clientY;
    const startHeight = latest.current.heightPx;
    const move = (e: globalThis.PointerEvent) => {
      const { getMaxPx, onChange } = latest.current;
      onChange(drawerHeightFromDrag(startHeight, startY, e.clientY, getMaxPx()));
    };
    const end = () => {
      teardown.current?.();
      setDragging(false);
    };
    const { style } = document.body;
    const previous = { userSelect: style.userSelect, cursor: style.cursor };
    style.userSelect = 'none';
    style.cursor = 'row-resize';
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    teardown.current = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      style.userSelect = previous.userSelect;
      style.cursor = previous.cursor;
      teardown.current = null;
    };
    setDragging(true);
  }, []);

  return { dragging, onPointerDown };
}
