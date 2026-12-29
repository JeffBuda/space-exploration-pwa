import type { GameState } from '@/engine/gameStateMachine.types';
import { MINIGAME_DEFS } from '@/minigames';
import { gameReducer } from '@/game/gameReducer';

/** A log with no scans: the planet never comes into focus and the scan times out. */
export const IDLE_SCAN_LOG = { steps: 600, events: [] } as const;

/**
 * Accept the scan of `bodyId` and win it with the oracle, leaving the body scanned in orbit.
 * The body must be in the system the ship is in; a refused scan throws instead of passing a test
 * on a state where nothing was scanned.
 */
export function winScan(state: GameState, bodyId: string): GameState {
  const started = gameReducer(state, {
    type: 'START_OR_ADVANCE_SCAN',
    payload: { bodyId },
  });
  const { active } = started.minigames;
  if (started.gamePhase !== 'MINIGAME' || active?.kind !== 'ORBITAL_PLANET_SCANR') {
    if (started.scannedBodyIds.includes(bodyId)) return started;
    throw new Error(`the scan of "${bodyId}" did not start in system "${state.currentLocationId}"`);
  }
  const log = MINIGAME_DEFS[active.kind].solve(active.key, active);
  const held = gameReducer(started, { type: 'MINIGAME_SUBMIT', payload: { log } });
  return gameReducer(held, { type: 'MINIGAME_ACKNOWLEDGE_RESULT' });
}

/** Submit the oracle's winning scan for the active run; other states pass through. */
export function winActiveScan(state: GameState): GameState {
  const { active } = state.minigames;
  if (state.gamePhase !== 'MINIGAME' || active?.kind !== 'ORBITAL_PLANET_SCANR') return state;
  const log = MINIGAME_DEFS[active.kind].solve(active.key, active);
  const held = gameReducer(state, { type: 'MINIGAME_SUBMIT', payload: { log } });
  return gameReducer(held, { type: 'MINIGAME_ACKNOWLEDGE_RESULT' });
}

/** Submit a scan that never sharpens the planet, so the run times out unscanned. */
export function loseScan(state: GameState): GameState {
  const held = gameReducer(state, { type: 'MINIGAME_SUBMIT', payload: { log: IDLE_SCAN_LOG } });
  return gameReducer(held, { type: 'MINIGAME_ACKNOWLEDGE_RESULT' });
}
