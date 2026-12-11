import { miningCycleSeconds } from '@/engine/mining';
import type { GameState } from '@/engine/gameStateMachine.types';

/** What is left of the current extraction cycle, or null when nothing is being mined. */
export function extractionSecondsLeft(state: GameState): number | null {
  if (state.gamePhase !== 'LANDED_MINING' || !state.miningElement) return null;
  const cycle = miningCycleSeconds(state.miningElement);
  if (!(cycle > 0)) return null;
  const left = cycle - state.miningProgressSeconds;
  return left > 0 ? left : cycle;
}
