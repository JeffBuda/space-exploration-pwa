/**
 * Internal/non-PyBot command specs split out of `commands.ts` so `commands.ts` stays within its
 * file-line budget. None of these actions carry a `pybot` binding (PB-100 default deny).
 */
export const INTERNAL_COMMANDS = {
  ABORT_LANDING: { callers: ['starbot'], risk: 'internal', args: [] },
  COMPLETE_INSTALL: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: ['isStandalone', 'existingRun'],
  },
  CONTINUE_ENDLESS_MODE: { callers: ['ui', 'starbot'], risk: 'navigate', args: [] },
  DEBUG_RESET_MINIGAME_PARAMS: { callers: ['ui'], risk: 'internal', args: ['kind', 'paramId'] },
  DEBUG_SET_BANKRUPTCY_LIMIT: { callers: ['ui'], risk: 'internal', args: ['limitCredits'] },
  DEBUG_SET_CREDITS: { callers: ['ui'], risk: 'internal', args: ['credits'] },
  DEBUG_SET_ENERGY: { callers: ['ui'], risk: 'internal', args: ['energy'] },
  DEBUG_SET_MINIGAME_PARAM: {
    callers: ['ui'],
    risk: 'internal',
    args: ['kind', 'paramId', 'value'],
  },
  DEBUG_START_MINIGAME: { callers: ['ui'], risk: 'internal', args: ['kind', 'practice'] },
  DISMISS_FINANCIAL_ALERT: { callers: ['ui'], risk: 'internal', args: ['alertId'] },
  ESTABLISH_COLONY: { callers: ['ui', 'starbot'], risk: 'spend', args: ['bodyId'] },
  FINISH_COLONY: { callers: ['ui', 'starbot'], risk: 'navigate', args: ['bodyId'] },
  MINIGAME_ABORT: { callers: ['ui', 'starbot'], risk: 'internal', args: [] },
  MINIGAME_SUBMIT: { callers: ['ui'], risk: 'internal', args: ['log'] },
  PIRATE_BREACH: { callers: ['starbot'], risk: 'risky', args: [] },
  RESET_NEW_RUN: { callers: ['ui', 'starbot'], risk: 'risky', args: [] },
  START_MINIGAME: { callers: ['ui', 'starbot'], risk: 'internal', args: ['kind'] },
  TAP_ROUTE_NODE: { callers: ['ui', 'starbot'], risk: 'navigate', args: ['nodeId'] },
  TICK: {
    callers: ['ui', 'starbot'],
    risk: 'internal',
    args: ['deltaMs', 'deltaSeconds', 'destinationHasSpaceport'],
  },
  TOGGLE_DEBUG_CONSOLE: { callers: [], risk: 'internal', args: [] },
  TOGGLE_SYSTEM_MENU: { callers: [], risk: 'internal', args: [] },
  SET_TUTORIAL_ENABLED: { callers: ['ui'], risk: 'internal', args: ['enabled'] },
  RESET_TUTORIAL: { callers: ['ui'], risk: 'internal', args: [] },
  SET_TUTORIAL_SCREEN_UNDERSTOOD: {
    callers: ['ui'],
    risk: 'internal',
    args: ['screenId', 'understood'],
  },
  TRIGGER_PIRATE_AMBUSH: { callers: [], risk: 'internal', args: [] },
  UPDATE_PROBE_SCRIPT: {
    callers: ['ui', 'starbot'],
    risk: 'internal',
    args: ['probeId', 'scriptName', 'source', 'lastVerifiedSnapshot'],
  },
  PROBE_STEP: {
    callers: ['ui'],
    risk: 'internal',
    args: ['probeId', 'memory', 'rng', 'fault', 'status', 'logs'],
  },
  PROBE_CLEAR_FAULT: { callers: ['ui', 'starbot'], risk: 'internal', args: ['probeId'] },
  PYBOT_ACTIVATE: {
    callers: ['ui', 'starbot'],
    risk: 'internal',
    args: ['scriptId', 'scriptName', 'source', 'languageVersion', 'resetMemory', 'rng'],
  },
  PYBOT_PAUSE: { callers: ['ui', 'starbot'], risk: 'internal', args: ['reason'] },
  PYBOT_RESUME: { callers: ['ui', 'starbot'], risk: 'internal', args: [] },
  PYBOT_DEACTIVATE: { callers: ['ui', 'starbot'], risk: 'internal', args: [] },
  PYBOT_RESET_MEMORY: { callers: ['ui', 'starbot'], risk: 'internal', args: [] },
  PYBOT_STEP: { callers: ['ui'], risk: 'internal', args: ['commit', 'actions'] },
} as const;
