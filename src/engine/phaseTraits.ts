import { lookup } from '@/lib/records';
import type { GamePhase, GameState } from './gameStateMachine.types';
import type { PhaseTraits } from './minigames/minigame.types';

const ROOM: PhaseTraits = {
  cadence: 'IDLE',
  onBody: false,
  routeLocked: false,
  inTransitFamily: false,
};
const LOCKED: PhaseTraits = { ...ROOM, routeLocked: true };
const AT_BODY: PhaseTraits = { ...ROOM, cadence: 'TIMED', onBody: true };

/** The traits of every phase but `MINIGAME`, whose traits come from the game on screen. */
const PHASE_TRAITS: Readonly<Record<Exclude<GamePhase, 'MINIGAME'>, PhaseTraits>> = {
  INSTALL_GATE: LOCKED,
  STAR_SYSTEM_HUB: ROOM,
  SPACEPORT_WELCOME: ROOM,
  SPACEPORT_MARKET: ROOM,
  SPACEPORT_JOB_BOARD: ROOM,
  SPACEPORT_BANK: ROOM,
  IN_TRANSIT: { ...ROOM, cadence: 'TIMED', inTransitFamily: true },
  PIRATE_LOSS: { ...LOCKED, inTransitFamily: true },
  // Orbiting has no running timer (the scan is a minigame), so its cadence is idle.
  ORBITING_BODY: { ...ROOM, onBody: true },
  LANDED_MINING: AT_BODY,
  END_GAME: LOCKED,
};

/** A minigame screen with no run behind it (a bad save): nothing about the world around it. */
const MINIGAME_FALLBACK: PhaseTraits = LOCKED;

/** The fixed traits of a phase named by id (a log entry); undefined for `MINIGAME` and unknown ids. */
export function traitsOfPhaseId(phase: string): PhaseTraits | undefined {
  return Object.prototype.hasOwnProperty.call(PHASE_TRAITS, phase)
    ? lookup(PHASE_TRAITS, phase)
    : undefined;
}

const ROOM_PHASES = Object.keys(PHASE_TRAITS) as readonly Exclude<GamePhase, 'MINIGAME'>[];

/** The phase named by `id` (a saved or logged id), or undefined when it is `MINIGAME` or unknown. */
export const roomPhaseOfId = (id: string): Exclude<GamePhase, 'MINIGAME'> | undefined =>
  ROOM_PHASES.find((phase) => phase === id);

/** What the game phase says about the world. One table instead of a set per consumer. */
export function traitsOf(state: Pick<GameState, 'gamePhase' | 'minigames'>): PhaseTraits {
  if (state.gamePhase === 'MINIGAME') return state.minigames.active?.traits ?? MINIGAME_FALLBACK;
  return PHASE_TRAITS[state.gamePhase];
}
