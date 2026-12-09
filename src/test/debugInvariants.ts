/** Test-only invariant check for the tester overrides in `GameState.debug` (not shipped in the app). */
import { MINIGAME_DEFS } from '@/minigames';
import type { DebugState } from '@/engine/gameStateMachine.types';

/**
 * Every override names a real parameter, holds a whole number inside its range and differs from the
 * default, and `tuned` is true exactly when any override exists. Throws on the first violation.
 */
export function assertValidDebugState(debug: DebugState): void {
  let overrides = 0;
  for (const [kind, params] of Object.entries(debug.minigameTuning)) {
    const def = Object.values(MINIGAME_DEFS).find((candidate) => candidate.kind === kind);
    if (!def) throw new Error(`debug tuning names unknown game ${kind}`);
    for (const [id, value] of Object.entries(params)) {
      const spec = def.params.find((candidate) => candidate.id === id);
      if (!spec) throw new Error(`debug tuning of ${kind} names unknown param ${id}`);
      const whole = Number.isInteger(value) && value >= spec.min && value <= spec.max;
      if (!whole)
        throw new Error(`debug tuning ${kind}.${id}=${value} is not a whole number in range`);
      if (value === spec.default) throw new Error(`debug tuning ${kind}.${id} equals its default`);
      overrides += 1;
    }
  }
  if (debug.tuned !== overrides > 0)
    throw new Error(`debug.tuned is ${debug.tuned} with ${overrides} overrides`);
}
