import type { GamePhase } from './gameStateMachine.types';

/** Warp starts only from a star system's hub or spaceport, never from orbit, a landing or a game screen. */
export function canEngageWarp(phase: GamePhase): boolean {
  return phase === 'STAR_SYSTEM_HUB' || phase === 'SPACEPORT_WELCOME';
}

/** The chart is locked mid-transit: the ship's course is fixed until it arrives. */
export function canEditChart(phase: GamePhase): boolean {
  return phase !== 'IN_TRANSIT';
}
