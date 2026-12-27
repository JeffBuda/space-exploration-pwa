import { useCallback } from 'react';
import type { MapSelectionControl } from '@/hooks/useMapSelection';

export interface StageSelectionTapsOptions {
  control: MapSelectionControl;
  /** Desktop: a click also charts the course, as before. Phones only select. */
  desktop: boolean;
  /** The ship's own system at a hub: the one system whose bodies can be picked. */
  frameSystemId?: string | null;
  onChartTap: (nodeId: string) => void;
}

/** What a tap on the map selects: a star, a body of the ship's own system, a port's system, or nothing. */
export function useStageSelectionTaps(options: StageSelectionTapsOptions) {
  const { control, desktop, frameSystemId, onChartTap } = options;
  const { select, clear } = control;
  const onNodeTap = useCallback(
    (nodeId: string) => {
      select({ kind: 'system', systemId: nodeId });
      if (desktop && nodeId !== frameSystemId) onChartTap(nodeId);
    },
    [select, desktop, frameSystemId, onChartTap]
  );
  const onBodyTap = useCallback(
    (systemId: string, bodyId: string) =>
      select(
        systemId === frameSystemId
          ? { kind: 'body', systemId, bodyId }
          : { kind: 'system', systemId }
      ),
    [select, frameSystemId]
  );
  const onPortTap = useCallback(
    (systemId: string) => select({ kind: 'system', systemId }),
    [select]
  );
  return { onNodeTap, onBodyTap, onPortTap, onBackgroundTap: clear };
}
