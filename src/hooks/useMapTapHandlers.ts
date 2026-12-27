import { useCallback, type PointerEvent as ReactPointerEvent } from 'react';

export interface MapTapHandlersOptions {
  /** The ship's own system at a hub: a tap on its star frames it, and never charts it. */
  frameSystemId?: string | null;
  focusSystem: (nodeId: string) => void;
  /** True when the pointer travelled far enough to count as a pan, not a tap. */
  shouldIgnoreTap: () => boolean;
  handlePointerUp: (event: ReactPointerEvent<HTMLDivElement>) => void;
  /** Every star tap selects the star; a tap on empty space or a pan never gets here. */
  onNodeTap: (nodeId: string) => void;
  /** Desktop only: a click on a star other than the framed one also charts it. */
  onChartNode?: (nodeId: string) => void;
  /** Pans a just-selected star clear of the sheet that opens over the map's bottom edge. */
  onRevealNode?: (nodeId: string) => void;
  onBodyTap?: (systemId: string, bodyId: string) => void;
  onPortTap?: (systemId: string) => void;
  onBackgroundTap?: () => void;
}

/** What a tap on a star, body, port or empty space does, with pan gestures filtered out. */
export function useMapTapHandlers(options: MapTapHandlersOptions) {
  const { frameSystemId, focusSystem, shouldIgnoreTap, handlePointerUp } = options;
  const { onNodeTap, onChartNode, onRevealNode, onBodyTap, onPortTap, onBackgroundTap } = options;

  const handleNodeTap = useCallback(
    (nodeId: string) => {
      if (shouldIgnoreTap()) return;
      onNodeTap(nodeId);
      if (nodeId === frameSystemId) {
        focusSystem(nodeId);
        return;
      }
      onChartNode?.(nodeId);
      onRevealNode?.(nodeId);
    },
    [shouldIgnoreTap, onNodeTap, frameSystemId, focusSystem, onChartNode, onRevealNode]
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
