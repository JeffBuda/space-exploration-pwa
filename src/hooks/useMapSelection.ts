import { useCallback, useState } from 'react';
import type { GamePhase } from '@/engine/gameStateMachine.types';
import type { MapSelection } from '@/lib/mapSelection';

/** The picked star or body, UI-only: tap selects, the sheet's button commits. */
export interface MapSelectionControl {
  readonly selection: MapSelection | null;
  readonly select: (selection: MapSelection) => void;
  readonly clear: () => void;
}

/** Holds what the player picked on the map. It clears the moment the game phase changes. */
export function useMapSelection(
  phase: GamePhase,
  initial: MapSelection | null = null
): MapSelectionControl {
  const [seenPhase, setSeenPhase] = useState(phase);
  const [selection, setSelection] = useState<MapSelection | null>(initial);
  if (seenPhase !== phase) {
    setSeenPhase(phase);
    setSelection(null);
  }
  const clear = useCallback(() => setSelection(null), []);
  return { selection, select: setSelection, clear };
}
