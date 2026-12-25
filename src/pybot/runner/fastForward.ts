import { SECONDS_PER_HOUR, TICK_CADENCE_MS } from '@/engine/constants';
import type { PyBotState, RunnerGameState } from './state';

const BOUNDARY_EPSILON = 1e-6;

/**
 * Tick cadence in milliseconds for `state`, matching `src/engine/tickCadence.ts`
 * without importing engine phase helpers forbidden in `src/pybot/`.
 */
export function tickCadenceFor(state: RunnerGameState): number {
  if (state.gamePhase === 'IN_TRANSIT' || state.gamePhase === 'LANDED_MINING') {
    return TICK_CADENCE_MS.TIMED;
  }
  if (state.gamePhase === 'MINIGAME') {
    const cadence = state.minigames.active?.traits?.cadence ?? 'IDLE';
    return TICK_CADENCE_MS[cadence];
  }
  return TICK_CADENCE_MS.IDLE;
}

function nextContractExpiryDelta(state: RunnerGameState): number {
  return state.activeContracts.reduce(
    (min, contract) =>
      contract.remainingSeconds !== null && contract.remainingSeconds > 0
        ? Math.min(min, contract.remainingSeconds)
        : min,
    Number.POSITIVE_INFINITY
  );
}

function nextProbeDelta(state: RunnerGameState): number {
  return state.activeProbes.reduce(
    (min, probe) =>
      probe.legRemainingSeconds > 0 ? Math.min(min, probe.legRemainingSeconds) : min,
    Number.POSITIVE_INFINITY
  );
}

function canFastForwardPhase(state: RunnerGameState): boolean {
  if (state.colonyEstablishments.length > 0) return false;
  if (state.currentEnergy < state.maxEnergy) return false;
  if (state.gamePhase === 'LANDED_MINING') return false;
  if (state.gamePhase === 'MINIGAME' || state.gamePhase === 'PIRATE_LOSS') return false;
  if (state.gamePhase === 'IN_TRANSIT' && !state.ambushTriggeredThisLeg) return false;
  return true;
}

function earliestEventDelta(state: RunnerGameState, pybot: PyBotState): number {
  const heartbeat = pybot.nextHeartbeatAtSeconds - state.elapsedSeconds;
  const hourly = SECONDS_PER_HOUR - state.hourlyRemainderSeconds;
  const hop = state.activeHop ? state.activeHop.remainingSeconds : Number.POSITIVE_INFINITY;
  return Math.min(
    heartbeat > 0 ? heartbeat : Number.POSITIVE_INFINITY,
    hourly > 0 ? hourly : Number.POSITIVE_INFINITY,
    hop > 0 ? hop : Number.POSITIVE_INFINITY,
    nextProbeDelta(state),
    nextContractExpiryDelta(state)
  );
}

export interface FastForwardBounds {
  readonly maxGameSeconds: number;
  readonly fastForward: boolean;
}

export function tickDeltaFor(
  state: RunnerGameState,
  pybot: PyBotState,
  bounds: FastForwardBounds,
  hasActions: boolean
): number {
  const cadenceSeconds = tickCadenceFor(state) / 1000;
  const remaining = Math.max(0, bounds.maxGameSeconds - state.elapsedSeconds);
  if (!bounds.fastForward || hasActions || !canFastForwardPhase(state)) {
    return cadenceSeconds;
  }
  const bound = Math.min(earliestEventDelta(state, pybot), remaining);
  const gridSteps = Math.floor((bound - BOUNDARY_EPSILON) / cadenceSeconds);
  return gridSteps > 1 ? gridSteps * cadenceSeconds : cadenceSeconds;
}
