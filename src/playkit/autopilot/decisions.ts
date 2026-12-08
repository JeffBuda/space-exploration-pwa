import type { GameAction } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import { SECONDS_PER_ENERGY } from '@/engine/energy';
import type { Decision } from './types';

export const decide = (action: GameAction, reason: string): Decision => ({ action, reason });

export function wait(seconds: number, reason: string): Decision {
  const deltaSeconds = Math.max(1, Math.ceil(seconds));
  return decide({ type: 'TICK', payload: { deltaMs: deltaSeconds * 1000, deltaSeconds } }, reason);
}

export function waitForEnergy(state: GameState, needed: number, reason: string): Decision {
  return wait((needed - state.currentEnergy) * SECONDS_PER_ENERGY + 1, reason);
}
