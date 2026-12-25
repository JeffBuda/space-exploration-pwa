import type { GameAction, GamePhase, GameState } from './gameStateMachine.types';

/** Warp starts only from a star system's hub or spaceport, never from orbit, a landing or a game screen. */
export function canEngageWarp(phase: GamePhase): boolean {
  return phase === 'STAR_SYSTEM_HUB' || phase === 'SPACEPORT_WELCOME';
}

/** The state a departure reads: where the ship is and whether a colony build is under way. */
export type DepartureState = Pick<GameState, 'gamePhase' | 'colonyEstablishments'>;

/**
 * The actions that carry the ship to a place warp can start from, so a charted course can be
 * flown from anywhere on the ground or in orbit. Empty when warp can start right now; null when
 * the ship cannot leave on its own: in flight, ambushed, in a minigame, after the game ends, or
 * while taking off would forfeit a colony build under way.
 */
export function departureActions(state: DepartureState): readonly GameAction[] | null {
  switch (state.gamePhase) {
    case 'STAR_SYSTEM_HUB':
    case 'SPACEPORT_WELCOME':
      return [];
    case 'SPACEPORT_MARKET':
      return [{ type: 'LEAVE_MARKET' }];
    case 'SPACEPORT_JOB_BOARD':
      return [{ type: 'LEAVE_JOB_BOARD' }];
    case 'SPACEPORT_BANK':
      return [{ type: 'LEAVE_BANK' }];
    case 'ORBITING_BODY':
      return [{ type: 'BACK_TO_SYSTEM' }];
    case 'LANDED_MINING':
      return state.colonyEstablishments.length === 0
        ? [{ type: 'TAKE_OFF' }, { type: 'BACK_TO_SYSTEM' }]
        : null;
    case 'IN_TRANSIT':
    case 'PIRATE_LOSS':
    case 'MINIGAME':
    case 'INSTALL_GATE':
    case 'END_GAME':
      return null;
  }
}

/** True when a charted course can be flown from here, directly or after leaving the ground or orbit. */
export function canDepart(state: DepartureState): boolean {
  return departureActions(state) !== null;
}
