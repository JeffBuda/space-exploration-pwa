import { useState } from 'react';
import type { GameState } from '@/engine/gameStateMachine.types';
import type { StarNode } from '@/engine/mapTypes';
import { probeFocusPoint, type ProbeUiControl } from '@/lib/probeFleetView';
import type { MapFocusRequest } from '@/lib/probeMapPoint';

/**
 * The Probes tab's selection and its "show on map" request. Both are UI state: the selection is
 * the probe open in the tab, and a jump folds the drawer away and asks the map to centre once.
 */
export function useProbeUi(
  state: GameState,
  nodes: Readonly<Record<string, StarNode>>,
  showMap: () => void
): ProbeUiControl {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focusRequest, setFocusRequest] = useState<MapFocusRequest | null>(null);
  const jump = (probeId: string) => {
    const point = probeFocusPoint(state, probeId, nodes);
    if (point === null) return;
    setFocusRequest((previous) => ({ id: (previous?.id ?? 0) + 1, point }));
    showMap();
  };
  return { selectedId, select: setSelectedId, focusRequest, jump };
}
