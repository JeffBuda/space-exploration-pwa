/**
 * Tester new run: the same fresh start as New run, but on a sector the tester picks by seed, so a bug
 * seen on one seed can be reproduced. The run is flagged as using debug commands. The seed comes from
 * free text, so anything that is not a short plain string leaves the state alone.
 */
import type { GameAction, GameState } from './gameStateMachine.types';
import { INITIAL_DEBUG } from './gameStateMachine.minigameDebug';
import { startRunFromSeed } from './gameStateMachine.transitions';

export const MAX_DEBUG_SEED_LENGTH = 64;

/** A seed with no spaces and at most 64 characters, or null. */
export function cleanDebugSeed(payload: unknown): string | null {
  if (typeof payload !== 'object' || payload === null || !('seed' in payload)) return null;
  const { seed } = payload;
  if (typeof seed !== 'string') return null;
  const trimmed = seed.trim();
  const valid =
    trimmed.length > 0 && trimmed.length <= MAX_DEBUG_SEED_LENGTH && !/\s/.test(trimmed);
  return valid ? trimmed : null;
}

export function handleDebugNewRun(state: GameState, action: GameAction): GameState {
  if (action.type !== 'DEBUG_NEW_RUN') return state;
  const seed = cleanDebugSeed(action.payload);
  if (seed === null) return state;
  return { ...startRunFromSeed(state, seed), debug: { ...INITIAL_DEBUG, commandUsed: true } };
}
