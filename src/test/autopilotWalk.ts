import { createInitialGameState, type GameState } from '@/engine/gameStateMachine';
import { createAutopilotMemory } from '@/playkit/autopilot/memory';
import { solveNextAction } from '@/playkit/autopilot/solver';
import type { Decision } from '@/playkit/autopilot/types';
import { gameReducer } from '@/game/gameReducer';
import { ORACLES } from './oracles';

/** Plays `seed` with the autopilot and reports every state the bot decides on, and the state it leaves. */
export function walk(
  seed: string,
  onState: (state: GameState, decision: Decision, after: GameState) => void,
  maxSteps = 400
): GameState {
  let state = createInitialGameState(seed);
  let memory = createAutopilotMemory();
  for (let step = 0; step < maxSteps && state.gamePhase !== 'END_GAME'; step += 1) {
    const next = solveNextAction(state, memory, ORACLES);
    const after = gameReducer(state, next.decision.action);
    onState(state, next.decision, after);
    memory = next.memory;
    state = after;
  }
  return state;
}
