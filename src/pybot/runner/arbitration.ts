import type { GameAction } from '@/engine/gameStateMachine.types';
import { pausePyBot, type PyBotState } from './state';

/**
 * Actions that do not count as a captain override and therefore do not pause an ACTIVE PyBot
 * (SPEC.md section 8, PB-130). Includes passive UI/clock actions, live AutoPylot config patches,
 * and port sub-screen actions (market, job board, bank) so AutoPylot holds and auto-resumes.
 */
export const PASSIVE_ACTIONS: ReadonlySet<GameAction['type']> = Object.freeze(
  new Set<GameAction['type']>([
    'TICK',
    'TIME_SKIP_CLICK',
    'TOGGLE_SYSTEM_MENU',
    'TOGGLE_DEBUG_CONSOLE',
    'DISMISS_FINANCIAL_ALERT',
    'ACK_DISCOVERY',
    'DISMISS_EXPIRED_CONTRACT_NOTICE',
    'DISMISS_PROBE_NOTICE',
    'SET_TUTORIAL_ENABLED',
    'RESET_TUTORIAL',
    'SET_TUTORIAL_SCREEN_UNDERSTOOD',
    'ENTER_MARKET',
    'LEAVE_MARKET',
    'EXECUTE_TRADE',
    'ENTER_JOB_BOARD',
    'LEAVE_JOB_BOARD',
    'ACCEPT_CONTRACT',
    'COMPLETE_CONTRACT',
    'ENTER_BANK',
    'LEAVE_BANK',
    'TAKE_LOAN',
    'PAYOFF_LOAN',
    'PYBOT_PATCH_MEMORY',
  ])
);

/** True when `actionType` is passive and may run without pausing PyBot. */
export function isPassiveAction(actionType: GameAction['type']): boolean {
  return PASSIVE_ACTIONS.has(actionType);
}

/**
 * Pause an ACTIVE PyBot when the captain or StarBot dispatches a non-passive gameplay action.
 * Passive actions and non-ACTIVE modes are returned unchanged.
 */
export function applyCaptainOverride(
  pybot: PyBotState,
  actionType: GameAction['type']
): PyBotState {
  if (pybot.mode !== 'ACTIVE' || isPassiveAction(actionType)) {
    return pybot;
  }
  return pausePyBot(pybot);
}
