/** The one place an outcome changes the game: a closed list of effects, applied in order. */
import { lookup } from '@/lib/records';
import { bumpMilestone } from '../milestoneTracker';
import { withDefaultMiningElement } from '../mining';
import type { GameState } from '../gameStateMachine.types';
import type { Effect } from './outcome.types';

function bodySafety(state: GameState): 'Safe' | 'Unsafe' {
  const body = lookup(state.universeBodies, state.currentLocationId)?.find(
    (candidate) => candidate.id === state.selectedBodyId
  );
  return body?.safety ?? 'Safe';
}

const changeEnergy = (state: GameState, delta: number): GameState => ({
  ...state,
  currentEnergy: Math.min(state.maxEnergy, Math.max(0, state.currentEnergy + Math.trunc(delta))),
});

function applyEffect(state: GameState, effect: Effect): GameState {
  switch (effect.kind) {
    case 'RETURN_TO':
      return { ...state, gamePhase: effect.phase };
    case 'MILESTONE':
      return { ...state, milestones: bumpMilestone(state.milestones, effect.counter) };
    case 'ENERGY':
      return changeEnergy(state, effect.delta);
    case 'ENERGY_BY_SAFETY':
      return changeEnergy(state, effect.delta[bodySafety(state)]);
    case 'DEFAULT_MINING_ELEMENT':
      return withDefaultMiningElement(state);
    case 'MARK_BODY_SCANNED': {
      const bodyId = state.selectedBodyId;
      if (bodyId === null || state.scannedBodyIds.includes(bodyId)) return state;
      return { ...state, scannedBodyIds: [...state.scannedBodyIds, bodyId] };
    }
    case 'CREDITS':
      return { ...state, credits: Math.max(0, state.credits + Math.trunc(effect.delta)) };
  }
}

/** Applies `effects` to `state` in order. Energy stays within 0 and the maximum, credits never go below 0. */
export function applyOutcome(state: GameState, effects: readonly Effect[]): GameState {
  return effects.reduce((acc, effect) => applyEffect(acc, effect), state);
}
