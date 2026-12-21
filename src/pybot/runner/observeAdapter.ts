import type { observe } from '@/playkit/observe';
import type { Observation } from '@/playkit/types';
import type { RunnerGameState } from './state';

/**
 * Observer signature injected into `step()` and `runHeadless()`.
 */
export type ObserveFn<S extends RunnerGameState = RunnerGameState> = (state: S) => Observation;

/** The minigame registry parameter accepted by `playkit/observe` without importing `engineEnv`. */
export type ObserveRegistry = Parameters<typeof observe>[1];

/** Re-export of `playkit/observe` so `src/pybot-ide` observes game state through `src/pybot`. */
export { observe as observeWithRegistry } from '@/playkit/observe';

/** Empty registry for callers without `src/minigames` (they resolve `activeMinigame` from `state.gamePhase`). */
export const EMPTY_OBSERVE_REGISTRY: ObserveRegistry = Object.freeze({
  get: () => undefined,
  forTrigger: () => undefined,
});

/** Wrap a composition-root observation function into a typed `ObserveFn`. */
export function createObserver<S extends RunnerGameState>(project: ObserveFn<S>): ObserveFn<S> {
  return (state) => project(state);
}
