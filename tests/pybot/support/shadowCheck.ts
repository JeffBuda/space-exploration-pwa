import type { GameAction, GameState } from '@/engine/gameStateMachine.types';
import type { ChangesGame } from '../../../src/pybot/host/planCommand';

/**
 * The shadow check the composition root injects (PB-032), as the tests build it: apply the planned actions to the state the
 * script saw, in order, and ask whether anything changed. The rule is AutoBot's `changedNothing` (engine/autobotStep.ts).
 */
export function shadowCheckOf(
  state: GameState,
  reduce: (current: GameState, action: GameAction) => GameState
): ChangesGame {
  return (actions) => {
    const after = actions.reduce<GameState>((current, action) => reduce(current, action), state);
    return !changedNothing(state, after);
  };
}

function changedNothing(before: GameState, after: GameState): boolean {
  if (before === after) {
    return true;
  }
  const afterByKey = new Map(Object.entries(after));
  const beforeEntries = Object.entries(before);
  return (
    beforeEntries.length === afterByKey.size &&
    beforeEntries.every(([key, value]) => Object.is(value, afterByKey.get(key)))
  );
}
