/**
 * Reducer handlers for the AutoBot charter: start, change orders, change mode, record a step.
 * Pure and copy-on-write like every handler. An action that changes nothing returns the very
 * state it was given, so callers (and the driver's rejection guard) can tell it did nothing.
 */
import {
  AUTOBOT_OBJECTIVE_LABELS,
  INITIAL_AUTOBOT_CHARTER,
  applyOrders,
  buildCharter,
  clearRunMemory,
  cleanReason,
  AUTOBOT_MODES,
} from './autobotCharter';
import { hasUncountedSurvey } from './autobotDuties';
import { isRecord } from '@/lib/records';
import type {
  AutoBotCharter,
  AutoBotLaunch,
  AutoBotMode,
  AutoBotStandingOrders,
  AutoBotStepRecord,
  GameState,
} from './gameStateMachine.types';

function withCharter(state: GameState, autobot: AutoBotCharter): GameState {
  return { ...state, autobot };
}

/** A charter needs a run to work in, and a route charter a target the player has already seen. */
function canStart(state: GameState, launch: AutoBotLaunch): boolean {
  if (state.gamePhase === 'INSTALL_GATE' || state.gamePhase === 'END_GAME') return false;
  if (launch.objective !== 'ROUTE_AND_SCAN') return true;
  return (
    launch.targetSystemId !== undefined && state.revealedNodeIds.includes(launch.targetSystemId)
  );
}

export function handleStartAutoBotCharter(state: GameState, launch: AutoBotLaunch): GameState {
  if (!isRecord(launch) || !canStart(state, launch)) return state;
  const reason = `Charter started: ${AUTOBOT_OBJECTIVE_LABELS[launch.objective]}`;
  return withCharter(state, buildCharter(state.autobot, launch, state.maxEnergy, reason));
}

export function handleUpdateAutoBotOrders(
  state: GameState,
  change: Partial<AutoBotStandingOrders>
): GameState {
  if (!isRecord(change)) return state;
  const orders = applyOrders(state.autobot.orders, change, state.maxEnergy);
  return orders === state.autobot.orders ? state : withCharter(state, { ...state.autobot, orders });
}

/** Counts the system the ship is in as surveyed once, when the charter finished its duties there. */
function withCurrentSystemCounted(state: GameState, charter: AutoBotCharter): AutoBotCharter {
  if (!hasUncountedSurvey({ ...state, autobot: charter })) return charter;
  return {
    ...charter,
    systemsSurveyedCount: charter.systemsSurveyedCount + 1,
    visitedCharterSystemIds: [...charter.visitedCharterSystemIds, state.currentLocationId],
  };
}

/** A resume forgets the last steps; at a scanned body it also marks the stop rule as already reviewed. */
function resume(state: GameState, reason: string): GameState {
  const { autobot } = state;
  if (autobot.mode !== 'HOLDING' && autobot.mode !== 'PAUSED') return state;
  const resumed: AutoBotCharter = {
    ...clearRunMemory(autobot),
    mode: 'ACTIVE',
    statusReason: reason,
  };
  const reviewing = state.gamePhase === 'ORBITING_BODY' ? state.selectedBodyId : null;
  return withCharter(
    state,
    reviewing === null ? resumed : { ...resumed, stopAcknowledgedBodyId: reviewing }
  );
}

function stop(state: GameState, reason: string): GameState {
  const { autobot } = state;
  if (autobot.mode === 'IDLE') return state;
  return withCharter(state, {
    ...INITIAL_AUTOBOT_CHARTER,
    id: autobot.id,
    orders: autobot.orders,
    statusReason: reason,
  });
}

function moveTo(
  state: GameState,
  from: readonly AutoBotMode[],
  mode: AutoBotMode,
  reason: string
): GameState {
  if (!from.includes(state.autobot.mode)) return state;
  const charter =
    mode === 'COMPLETED' ? withCurrentSystemCounted(state, state.autobot) : state.autobot;
  return withCharter(state, { ...charter, mode, statusReason: reason });
}

/**
 * A mode change. `IDLE` stops and clears the charter (the orders stay), `ACTIVE` resumes a hold or
 * pause, `HOLDING` is the player's hold, `PAUSED` a stop AutoBot or a rule asked for, `COMPLETED`
 * the planner's finish. A change the current mode does not allow is ignored.
 */
export function handleSetAutoBotMode(
  state: GameState,
  change: { readonly mode: AutoBotMode; readonly reason: string }
): GameState {
  if (
    !isRecord(change) ||
    typeof change.reason !== 'string' ||
    !AUTOBOT_MODES.includes(change.mode)
  )
    return state;
  const reason = cleanReason(change.reason);
  switch (change.mode) {
    case 'IDLE':
      return stop(state, reason);
    case 'ACTIVE':
      return resume(state, reason);
    case 'HOLDING':
      return moveTo(state, ['ACTIVE'], 'HOLDING', reason);
    case 'PAUSED':
      return moveTo(state, ['ACTIVE', 'HOLDING'], 'PAUSED', reason);
    case 'COMPLETED':
      return moveTo(state, ['ACTIVE'], 'COMPLETED', reason);
  }
}

/**
 * Notes one step in the charter, after the game action it sent has been applied: the reason, the
 * action type, a hop or a scanned body for the counters, and the current system once its duties
 * are done. A record outside `ACTIVE` is stale and ignored.
 */
export function handleRecordAutoBotStep(state: GameState, step: AutoBotStepRecord): GameState {
  const { autobot } = state;
  if (!isRecord(step) || autobot.mode !== 'ACTIVE') return state;
  const warped = step.actionType === 'ENGAGE_WARP' && state.gamePhase === 'IN_TRANSIT';
  const scannedBody =
    step.actionType === 'BACK_TO_SYSTEM' &&
    step.target !== undefined &&
    state.scannedBodyIds.includes(step.target);
  const recorded: AutoBotCharter = {
    ...autobot,
    statusReason: cleanReason(step.reason),
    hopsTakenCount: autobot.hopsTakenCount + (warped ? 1 : 0),
    bodiesScannedCount: autobot.bodiesScannedCount + (scannedBody ? 1 : 0),
    ...(step.actionType === null ? {} : { lastEmittedActionType: step.actionType }),
  };
  return withCharter(state, withCurrentSystemCounted(state, recorded));
}
