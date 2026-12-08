import type { GameState } from '@/engine/gameStateMachine.types';
import { codexStatus } from '@/playkit/autopilot/advisor';

/** Atomic numbers of undiscovered elements that a revealed system hints at. */
export function hintedElementIds(state: GameState): readonly number[] {
  return Object.entries(codexStatus(state))
    .filter(([, status]) => status === 'hinted')
    .map(([atomicNumber]) => Number(atomicNumber));
}
