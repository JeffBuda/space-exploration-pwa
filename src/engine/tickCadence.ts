import { TICK_CADENCE_MS } from './constants';
import type { GamePhase, GameState } from './gameStateMachine.types';

type CadenceClass = keyof typeof TICK_CADENCE_MS;

const PHASE_CADENCE: Record<GamePhase, CadenceClass> = {
  INSTALL_GATE: 'IDLE',
  STAR_SYSTEM_HUB: 'IDLE',
  SPACEPORT_WELCOME: 'IDLE',
  SPACEPORT_MARKET: 'IDLE',
  SPACEPORT_JOB_BOARD: 'IDLE',
  IN_TRANSIT: 'TIMED',
  PIRATE_ENCOUNTER: 'IDLE',
  PIRATE_LOSS: 'IDLE',
  ORBITING_BODY: 'TIMED',
  LANDING_APPROACH: 'TIMED',
  MINING_PROBE_LANDER: 'IDLE',
  LANDED_MINING: 'TIMED',
  CODEX_VICTORY: 'IDLE',
};

const isIdleScan = (state: GameState): boolean =>
  state.gamePhase === 'ORBITING_BODY' && state.scanRemainingSeconds <= 0;

/** Milliseconds between `TICK` actions that this state needs. */
export function tickCadenceMs(state: GameState): number {
  const cadence = isIdleScan(state) ? 'IDLE' : PHASE_CADENCE[state.gamePhase];
  return TICK_CADENCE_MS[cadence];
}
