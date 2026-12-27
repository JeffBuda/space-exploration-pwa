import { useCallback, useState } from 'react';
import type { GamePhase } from '@/engine/gameStateMachine.types';
import type { MapSelection, MapSelectionControl } from '@/lib/mapSelection';

/** The map's selection. It resets the moment the game phase changes, so it never outlives its place. */
export function useMapSelection(phase: GamePhase): MapSelectionControl {
  const [seenPhase, setSeenPhase] = useState(phase);
  const [selection, setSelection] = useState<MapSelection | null>(null);
  if (seenPhase !== phase) {
    setSeenPhase(phase);
    setSelection(null);
  }
  const clear = useCallback(() => setSelection(null), []);
  return { selection, select: setSelection, clear };
}
