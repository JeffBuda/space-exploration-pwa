import { useCallback, type PointerEvent as ReactPointerEvent } from 'react';
import type { MapInteractionMode } from '@/engine/mapTypes';

export interface MapTapHandlersOptions {
  mode: MapInteractionMode;
  /** The ship's own system: a tap on its star in Edit Route frames it instead of editing the route. */
  frameSystemId?: string | null;
  focusSystem: (nodeId: string) => void;
  /** True when the pointer travelled far enough to count as a pan, not a tap. */
  shouldIgnoreTap: () => boolean;
  handlePointerUp: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onInfoModeNodeTap: (nodeId: string) => void;
  onEditModeNodeTap: (nodeId: string) => void;
  onBodyTap?: (systemId: string, bodyId: string) => void;
  onPortTap?: (systemId: string) => void;
  onBackgroundTap?: () => void;
}

/** What a tap on a star, body, port or empty space does, with pan gestures filtered out. */
export function useMapTapHandlers(options: MapTapHandlersOptions) {
  const { mode, frameSystemId, focusSystem, shouldIgnoreTap, handlePointerUp } = options;
  const { onInfoModeNodeTap, onEditModeNodeTap, onBodyTap, onPortTap, onBackgroundTap } = options;

  const handleNodeTap = useCallback(
    (nodeId: string) => {
      if (shouldIgnoreTap()) return;
      if (mode === 'info') onInfoModeNodeTap(nodeId);
      else if (nodeId === frameSystemId) focusSystem(nodeId);
      else onEditModeNodeTap(nodeId);
    },
    [shouldIgnoreTap, mode, frameSystemId, focusSystem, onInfoModeNodeTap, onEditModeNodeTap]
  );
  const handleBodyTap = useCallback(
    (systemId: string, bodyId: string) => {
      if (!shouldIgnoreTap()) onBodyTap?.(systemId, bodyId);
    },
    [shouldIgnoreTap, onBodyTap]
  );
  const handlePortTap = useCallback(
    (systemId: string) => {
      if (!shouldIgnoreTap()) onPortTap?.(systemId);
    },
    [shouldIgnoreTap, onPortTap]
  );
  const handleViewportPointerUp = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      handlePointerUp(event);
      const onTarget = event.target instanceof Element && event.target.closest('[role="button"]');
      if (!onTarget && !shouldIgnoreTap()) onBackgroundTap?.();
    },
    [handlePointerUp, shouldIgnoreTap, onBackgroundTap]
  );
  return { handleNodeTap, handleBodyTap, handlePortTap, handleViewportPointerUp };
}
