/** Exhaustive intent ledger (ARC-006): each action is an intent, `internal`, or `missing`. */

import type { GameAction } from '@/engine/gameStateMachine.types';
import { FLIGHT_INTENTS } from './intentsFlight';
import { PORT_INTENTS } from './intentsPort';
import { SESSION_INTENTS } from './intentsSession';
import { SURFACE_INTENTS } from './intentsSurface';
import type { LedgerEntry } from './types';

export const INTENT_LEDGER: Record<GameAction['type'], LedgerEntry> = {
  ...FLIGHT_INTENTS,
  ...PORT_INTENTS,
  ...SURFACE_INTENTS,
  ...SESSION_INTENTS,
  TICK: 'internal',
  TRIGGER_PIRATE_AMBUSH: 'internal',
  MINIGAME_SUBMIT: 'internal',
  MINIGAME_ACKNOWLEDGE_RESULT: 'internal',
  TOGGLE_SYSTEM_MENU: 'internal',
  TOGGLE_DEBUG_CONSOLE: 'internal',
  DEBUG_SET_CREDITS: 'internal',
  DEBUG_SET_BANKRUPTCY_LIMIT: 'internal',
  DISMISS_FINANCIAL_ALERT: 'internal',
  DEBUG_SET_ENERGY: 'internal',
  DEBUG_SET_MINIGAME_PARAM: 'internal',
  DEBUG_RESET_MINIGAME_PARAMS: 'internal',
  DEBUG_START_MINIGAME: 'internal',
  START_MINIGAME: 'internal',
  MINIGAME_ABORT: 'internal',
  ABORT_LANDING: 'internal',
  START_AUTOBOT_CHARTER: 'internal',
  UPDATE_AUTOBOT_ORDERS: 'internal',
  SET_AUTOBOT_MODE: 'internal',
  RECORD_AUTOBOT_STEP: 'internal',
  SET_TUTORIAL_ENABLED: 'internal',
  RESET_TUTORIAL: 'internal',
  SET_TUTORIAL_SCREEN_UNDERSTOOD: 'internal',
  PYBOT_ACTIVATE: 'internal',
  PYBOT_PAUSE: 'internal',
  PYBOT_RESUME: 'internal',
  PYBOT_DEACTIVATE: 'internal',
  PYBOT_RESET_MEMORY: 'internal',
  PYBOT_STEP: 'internal',
};
