import type { GameState } from '@/engine/gameStateMachine.types';

/** Said once, the first time a line changes the game: the run is flagged as using debug commands. */
export const marked = (before: GameState): string =>
  before.debug.commandUsed ? '' : ' This run is now marked as using debug commands.';
