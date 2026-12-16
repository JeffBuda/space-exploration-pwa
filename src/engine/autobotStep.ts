/**
 * One AutoBot step as the actions to send: the planner's decision turned into game actions plus
 * the bookkeeping actions that keep the charter and the Log in step. The caller supplies the
 * reducer, so the engine stays free of the games; the step asks it whether the game action would
 * change anything before sending it, and pauses the charter when it would not (the anti-loop guard).
 */
import { planNextAutoBotDecision } from './autobotEngine';
import type { AutoBotDecision, AutoBotMode, GameAction, GameState } from './gameStateMachine.types';

export type StepReducer = (state: GameState, action: GameAction) => GameState;

type DispatchDecision = Extract<AutoBotDecision, { kind: 'DISPATCH' }>;

/** True when the reducer returned the state it was given, or a copy whose every field is unchanged. */
export function changedNothing(before: GameState, after: GameState): boolean {
  if (before === after) return true;
  const beforeEntries = Object.entries(before);
  const afterByKey = new Map(Object.entries(after));
  return (
    beforeEntries.length === afterByKey.size &&
    beforeEntries.every(([key, value]) => Object.is(value, afterByKey.get(key)))
  );
}

/** The body or system a game action addresses, for the Log. */
function targetOf(state: Readonly<GameState>, action: GameAction): string | undefined {
  if (action.type === 'SELECT_BODY' || action.type === 'START_OR_ADVANCE_SCAN') {
    return action.payload.bodyId;
  }
  if (action.type === 'PLOT_ROUTE_NODE') return action.payload.nodeId;
  if (action.type === 'BACK_TO_SYSTEM') return state.selectedBodyId ?? undefined;
  if (action.type === 'ENGAGE_WARP') return state.activeRoute.at(0);
  if (action.type === 'SCAN_CURRENT_SYSTEM' || action.type === 'UNDOCK_TO_ORBIT') {
    return state.currentLocationId;
  }
  return undefined;
}

const setMode = (mode: AutoBotMode, reason: string): GameAction => ({
  type: 'SET_AUTOBOT_MODE',
  payload: { mode, reason },
});

function recordStep(
  actionType: GameAction['type'] | null,
  target: string | undefined,
  reason: string
): GameAction {
  return {
    type: 'RECORD_AUTOBOT_STEP',
    payload: target === undefined ? { actionType, reason } : { actionType, target, reason },
  };
}

function dispatchStep(
  state: Readonly<GameState>,
  decision: DispatchDecision,
  reduce: StepReducer
): readonly GameAction[] {
  const { action, reason } = decision;
  if (changedNothing(state, reduce(state, action))) {
    return [setMode('PAUSED', `Paused: the game rejected ${action.type} (${reason})`)];
  }
  return [action, recordStep(action.type, targetOf(state, action), reason)];
}

/**
 * The actions to send this tick: none when AutoBot is not active, otherwise at most one game
 * action followed by its record, a mode change, or a record of a changed hold reason.
 */
export function planAutoBotStep(
  state: Readonly<GameState>,
  reduce: StepReducer
): readonly GameAction[] {
  if (state.autobot.mode !== 'ACTIVE') return [];
  const decision = planNextAutoBotDecision(state);
  switch (decision.kind) {
    case 'DISPATCH':
      return dispatchStep(state, decision, reduce);
    case 'HOLD':
      return decision.reason === state.autobot.statusReason
        ? []
        : [recordStep(null, undefined, decision.reason)];
    case 'PAUSE':
      return [setMode('PAUSED', decision.reason)];
    case 'COMPLETE':
      return [setMode('COMPLETED', decision.reason)];
  }
}
