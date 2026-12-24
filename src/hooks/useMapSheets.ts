import { useState } from 'react';
import type { GamePhase } from '@/engine/gameStateMachine.types';

/** UI-only state of the sheet over the Star Map. None of it is game state or persisted. */
export interface MapSheetsControl {
  /** The phase sheet is folded to its peek bar so the player can use the map. */
  readonly minimized: boolean;
  readonly onMinimizedChange: (minimized: boolean) => void;
}

/** Holds whether the phase sheet is folded. It resets the moment the game phase changes. */
export function useMapSheets(phase: GamePhase): MapSheetsControl {
  const [seenPhase, setSeenPhase] = useState(phase);
  const [minimized, setMinimized] = useState(false);
  if (seenPhase !== phase) {
    setSeenPhase(phase);
    setMinimized(false);
  }
  return { minimized, onMinimizedChange: setMinimized };
}
