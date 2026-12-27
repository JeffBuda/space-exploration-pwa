/**
 * Tester time skip: the game clock moves forward as if that long had passed on screen, one ordinary
 * `TICK` per day at most, so mining, travel, freighters, probes and colonies all advance the way they
 * do in play. A week is the ceiling, so a slip of the finger cannot run a save past what it can stand.
 */
import { MAX_TICK_SECONDS } from './constants';
import type { EngineEnv } from './engineEnv';
import type { GameAction, GameState } from './gameStateMachine.types';
import { handleTick } from './gameStateMachine.transitions';

export const MAX_DEBUG_SKIP_SECONDS = 7 * MAX_TICK_SECONDS;

export function handleDebugSkipTime(
  env: EngineEnv,
  state: GameState,
  action: GameAction
): GameState {
  const seconds: unknown = action.type === 'DEBUG_SKIP_TIME' ? action.payload.seconds : null;
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return state;
  const total = Math.min(MAX_DEBUG_SKIP_SECONDS, Math.floor(seconds));
  if (total < 1) return state;
  const steps = Math.ceil(total / MAX_TICK_SECONDS);
  return Array.from({ length: steps }).reduce<GameState>((current, _, index) => {
    const step = Math.min(MAX_TICK_SECONDS, total - index * MAX_TICK_SECONDS);
    return handleTick(env, current, {
      type: 'TICK',
      payload: { deltaMs: step * 1000, deltaSeconds: step },
    });
  }, state);
}
