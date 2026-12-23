import type { PlannedAction } from '../host/plannedAction';
import type { RunnerGameState } from './state';

export function changedNothing(before: RunnerGameState, after: RunnerGameState): boolean {
  if (before === after) {
    return true;
  }
  const afterByKey = new Map(Object.entries(after));
  const beforeEntries = Object.entries(before);
  return (
    beforeEntries.length === afterByKey.size &&
    beforeEntries.every((entry: readonly [string, unknown]) =>
      Object.is(entry[1], afterByKey.get(entry[0]))
    )
  );
}

export function applyAll<S extends RunnerGameState>(
  reduce: (state: S, action: PlannedAction) => S,
  state: S,
  actions: readonly PlannedAction[]
): S {
  return actions.reduce<S>((current, action) => reduce(current, action), state);
}
