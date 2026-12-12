import { createInitialGameState, type GameState } from '@/engine/gameStateMachine';
import { createAutopilotMemory } from '@/playkit/autopilot/memory';
import { solveNextAction } from '@/playkit/autopilot/solver';
import type { Decision } from '@/playkit/autopilot/types';
import { gameReducer } from '@/game/gameReducer';
import { ORACLES } from './oracles';

/** Plays `seed` with the autopilot and reports every state the bot decides on. */
export function walk(
  seed: string,
  onState: (state: GameState, decision: Decision) => void,
  maxSteps = 400
): GameState {
  let state = createInitialGameState(seed);
  let memory = createAutopilotMemory();
  for (let step = 0; step < maxSteps && state.gamePhase !== 'CODEX_VICTORY'; step += 1) {
    const next = solveNextAction(state, memory, ORACLES);
    onState(state, next.decision);
    memory = next.memory;
    state = gameReducer(state, next.decision.action);
  }
  return state;
}
