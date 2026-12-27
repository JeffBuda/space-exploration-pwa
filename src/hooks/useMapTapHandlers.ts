import { useCallback, type PointerEvent as ReactPointerEvent } from 'react';

export interface MapTapHandlersOptions {
  /** The ship's own system at a hub: a tap on its star frames it, then selects it. */
  frameSystemId?: string | null;
  focusSystem: (nodeId: string) => void;
  /** Phones: lifts a just-tapped star out from under the selection sheet. */
  revealNode?: (nodeId: string) => void;
  /** True when the pointer travelled far enough to count as a pan, not a tap. */
  shouldIgnoreTap: () => boolean;
  handlePointerUp: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onNodeTap: (nodeId: string) => void;
  onBodyTap?: (systemId: string, bodyId: string) => void;
  onPortTap?: (systemId: string) => void;
  onBackgroundTap?: () => void;
}

/** What a tap on a star, body, port or empty space does, with pan gestures filtered out. */
export function useMapTapHandlers(options: MapTapHandlersOptions) {
  const { frameSystemId, focusSystem, revealNode, shouldIgnoreTap, handlePointerUp } = options;
  const { onNodeTap, onBodyTap, onPortTap, onBackgroundTap } = options;

  const handleNodeTap = useCallback(
    (nodeId: string) => {
      if (shouldIgnoreTap()) return;
      if (nodeId === frameSystemId) focusSystem(nodeId);
      else revealNode?.(nodeId);
      onNodeTap(nodeId);
    },
    [shouldIgnoreTap, frameSystemId, focusSystem, revealNode, onNodeTap]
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
