import type { Observation } from '@/playkit/types';
import { count, optionalOf, real, recordOf, text } from './fields';
import type { Value } from '../vm/values';

/**
 * What the runner adds to the game clock (SPEC.md section 3): how many game seconds the wake run covers, and how many
 * runs have happened. The game does not know either, so the runner passes them in.
 */
export interface RunnerClock {
  readonly offlineSeconds: number;
  readonly runCount: number;
}

/** `clock` (API.md section 2). */
export function clockRecord(observation: Observation, runner: RunnerClock): Value {
  return recordOf('clock', {
    elapsed_seconds: real(observation.elapsedSeconds),
    offline_seconds: real(runner.offlineSeconds),
    run_count: count(runner.runCount),
  });
}

/** `minigame` (API.md section 2). Only the open game's kind is observed; `result_pending` and `attempt` are not yet. */
export function minigameRecord(observation: Observation): Value {
  return recordOf('minigame', {
    active: optionalOf(observation.activeMinigame, text),
  });
}
