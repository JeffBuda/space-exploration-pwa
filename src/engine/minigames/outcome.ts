/** The one place an outcome changes the game: a closed list of effects, applied in order. */
import { bumpMilestone } from '../milestoneTracker';
import type { GameState } from '../gameStateMachine.types';
import type { Effect } from './outcome.types';

function applyEffect(state: GameState, effect: Effect): GameState {
  switch (effect.kind) {
    case 'RETURN_TO':
      return { ...state, gamePhase: effect.phase };
    case 'MILESTONE':
      return { ...state, milestones: bumpMilestone(state.milestones, effect.counter) };
    case 'ENERGY':
      return {
        ...state,
        currentEnergy: Math.min(
          state.maxEnergy,
          Math.max(0, state.currentEnergy + Math.trunc(effect.delta))
        ),
      };
    case 'CREDITS':
      return { ...state, credits: Math.max(0, state.credits + Math.trunc(effect.delta)) };
  }
}

/** Applies `effects` to `state` in order. Energy stays within 0 and the maximum, credits never go below 0. */
export function applyOutcome(state: GameState, effects: readonly Effect[]): GameState {
  return effects.reduce((acc, effect) => applyEffect(acc, effect), state);
}
