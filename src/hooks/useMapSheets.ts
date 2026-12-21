import { useState } from 'react';
import type { GamePhase } from '@/engine/gameStateMachine.types';

/** UI-only state of the sheets over the Star Map. None of it is game state or persisted. */
export interface MapSheetsControl {
  /** The phase sheet is folded to its peek bar so the player can use the map. */
  readonly minimized: boolean;
  readonly onMinimizedChange: (minimized: boolean) => void;
  /** The ship's system (orbit view, bodies, Spaceport) is open as an inspect sheet. */
  readonly systemOpen: boolean;
  readonly onSystemOpenChange: (open: boolean) => void;
}

/**
 * Holds which sheets are folded or open over the map. Both reset the moment the game phase
 * changes, so a sheet never carries over into the next phase.
 */
export function useMapSheets(phase: GamePhase): MapSheetsControl {
  const [seenPhase, setSeenPhase] = useState(phase);
  const [minimized, setMinimized] = useState(false);
  const [systemOpen, setSystemOpen] = useState(false);
  if (seenPhase !== phase) {
    setSeenPhase(phase);
    setMinimized(false);
    setSystemOpen(false);
  }
  return {
    minimized,
    onMinimizedChange: setMinimized,
    systemOpen,
    onSystemOpenChange: setSystemOpen,
  };
}
