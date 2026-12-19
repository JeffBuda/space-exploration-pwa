/**
 * Command registry (PB-012): one entry per GameAction type, saying who may call it, how much it
 * risks, which payload keys it carries and its PyBot name. Legality and planning stay in the
 * playkit ledger (INTENT_LEDGER).
 */
import type { GameAction } from './gameStateMachine.types';

/** Who dispatches an action: the UI, StarBot's planners, or the AutoBot engine. */
export type CommandCaller = 'ui' | 'starbot' | 'autobot';

/** `internal` marks an action no player or planner sends by intent. */
export type CommandRisk = 'read' | 'navigate' | 'spend' | 'risky' | 'internal';

type PayloadKeys<Action> = Action extends { payload?: infer Payload }
  ? keyof NonNullable<Payload>
  : never;

/** The payload keys an action carries. The host fills them for PyBot (PB-011). */
export type CommandArg<T extends GameAction['type']> = PayloadKeys<
  Extract<GameAction, { type: T }>
>;

export interface CommandSpec<T extends GameAction['type'] = GameAction['type']> {
  readonly callers: readonly CommandCaller[];
  readonly risk: CommandRisk;
  readonly args: readonly CommandArg<T>[];
  /** The Python name. Absent means PyBot may not call the action (default deny, PB-100). */
  readonly pybot?: string;
}

export const COMMANDS = {
  ABORT_LANDING: {
    callers: ['starbot'],
    risk: 'internal',
    args: [],
  },
  ACCEPT_CONTRACT: {
    callers: ['ui', 'starbot'],
    risk: 'spend',
    args: ['contract'],
  },
  ACKNOWLEDGE_PIRATE_LOSS: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: ['destinationHasSpaceport'],
  },
  ACK_DISCOVERY: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: [],
  },
  APPROACH_LANDING: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: [],
  },
  BACK_TO_SYSTEM: {
    callers: ['ui', 'starbot', 'autobot'],
    risk: 'navigate',
    args: [],
  },
  BUY_PROBE: {
    callers: ['ui', 'starbot'],
    risk: 'spend',
    args: ['tierId'],
  },
  CHART_FRONTIER_EDGE: {
    callers: ['starbot'],
    risk: 'navigate',
    args: ['frontierNodeId'],
  },
  CLEAR_ROUTE: {
    callers: ['ui', 'starbot', 'autobot'],
    risk: 'navigate',
    args: [],
  },
  COMPLETE_CONTRACT: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: ['contractId'],
  },
  COMPLETE_INSTALL: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: ['isStandalone', 'existingRun'],
  },
  CONTINUE_ENDLESS_MODE: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: [],
  },
  DEBUG_RESET_MINIGAME_PARAMS: {
    callers: ['ui'],
    risk: 'internal',
    args: ['kind', 'paramId'],
  },
  DEBUG_SET_BANKRUPTCY_LIMIT: {
    callers: ['ui'],
    risk: 'internal',
    args: ['limitCredits'],
  },
  DEBUG_SET_CREDITS: {
    callers: ['ui'],
    risk: 'internal',
    args: ['credits'],
  },
  DEBUG_SET_ENERGY: {
    callers: ['ui'],
    risk: 'internal',
    args: ['energy'],
  },
  DEBUG_SET_MINIGAME_PARAM: {
    callers: ['ui'],
    risk: 'internal',
    args: ['kind', 'paramId', 'value'],
  },
  DEBUG_START_MINIGAME: {
    callers: ['ui'],
    risk: 'internal',
    args: ['kind', 'practice'],
  },
  DISMISS_EXPIRED_CONTRACT_NOTICE: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: ['contractId'],
  },
  DISMISS_FINANCIAL_ALERT: {
    callers: ['ui'],
    risk: 'internal',
    args: ['alertId'],
  },
  DISMISS_PROBE_NOTICE: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: [],
  },
  ENGAGE_WARP: {
    callers: ['ui', 'starbot', 'autobot'],
    risk: 'spend',
    args: ['firstLegEnergyCost', 'firstLegSeconds'],
  },
  ENTER_BANK: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: [],
  },
  ENTER_JOB_BOARD: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: [],
  },
  ENTER_MARKET: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: [],
  },
  ENTER_SPACEPORT: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: ['hasSpaceport'],
  },
  ESTABLISH_COLONY: {
    callers: ['ui', 'starbot'],
    risk: 'spend',
    args: ['bodyId'],
  },
  EXECUTE_TRADE: {
    callers: ['ui', 'starbot'],
    risk: 'spend',
    args: ['direction', 'symbol', 'quantity', 'price', 'atomicNumber'],
  },
  FINISH_COLONY: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: ['bodyId'],
  },
  LAUNCH_PROBE: {
    callers: ['ui', 'starbot'],
    risk: 'spend',
    args: ['tierId', 'direction'],
  },
  LEAVE_BANK: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: [],
  },
  LEAVE_JOB_BOARD: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: [],
  },
  LEAVE_MARKET: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: [],
  },
  LOAD_ROUTE_SLOT: {
    callers: ['starbot'],
    risk: 'navigate',
    args: [],
  },
  MINIGAME_ABORT: {
    callers: ['ui', 'starbot'],
    risk: 'internal',
    args: [],
  },
  MINIGAME_ACKNOWLEDGE_RESULT: {
    callers: ['ui', 'starbot'],
    risk: 'internal',
    args: [],
    pybot: 'acknowledge_result',
  },
  MINIGAME_ASSIST: {
    callers: ['ui', 'starbot'],
    risk: 'risky',
    args: [],
  },
  MINIGAME_SUBMIT: {
    callers: ['ui'],
    risk: 'internal',
    args: ['log'],
  },
  PAYOFF_LOAN: {
    callers: ['ui', 'starbot'],
    risk: 'spend',
    args: ['loanId'],
  },
  PIRATE_BREACH: {
    callers: ['starbot'],
    risk: 'risky',
    args: [],
  },
  PLOT_ROUTE_NODE: {
    callers: ['ui', 'starbot', 'autobot'],
    risk: 'navigate',
    args: ['nodeId'],
  },
  RECORD_AUTOBOT_STEP: {
    callers: ['autobot'],
    risk: 'internal',
    args: ['actionType', 'target', 'reason'],
  },
  RESET_NEW_RUN: {
    callers: ['ui', 'starbot'],
    risk: 'risky',
    args: [],
  },
  SAVE_ROUTE_SLOT: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: [],
  },
  SCAN_CURRENT_SYSTEM: {
    callers: ['ui', 'starbot', 'autobot'],
    risk: 'navigate',
    args: [],
  },
  SELECT_BODY: {
    callers: ['ui', 'starbot', 'autobot'],
    risk: 'navigate',
    args: ['bodyId'],
  },
  SELECT_MINING_ELEMENT: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: ['elementSymbol'],
  },
  SET_AUTOBOT_MODE: {
    callers: ['ui', 'starbot', 'autobot'],
    risk: 'internal',
    args: ['mode', 'reason'],
  },
  START_AUTOBOT_CHARTER: {
    callers: ['starbot', 'autobot'],
    risk: 'internal',
    args: ['objective', 'targetSystemId', 'targetSystemCount', 'orders'],
  },
  START_MINIGAME: {
    callers: ['ui', 'starbot'],
    risk: 'internal',
    args: ['kind'],
  },
  START_OR_ADVANCE_SCAN: {
    callers: ['ui', 'starbot', 'autobot'],
    risk: 'navigate',
    args: ['bodyId'],
  },
  TAKE_LOAN: {
    callers: ['ui', 'starbot'],
    risk: 'spend',
    args: ['offerId'],
  },
  TAKE_OFF: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: [],
  },
  TAP_ROUTE_NODE: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: ['nodeId'],
  },
  TICK: {
    callers: ['ui', 'starbot'],
    risk: 'internal',
    args: ['deltaMs', 'deltaSeconds', 'destinationHasSpaceport'],
  },
  TIME_SKIP_CLICK: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: ['comboTier', 'destinationHasSpaceport'],
  },
  TOGGLE_DEBUG_CONSOLE: {
    callers: [],
    risk: 'internal',
    args: [],
  },
  TOGGLE_SYSTEM_MENU: {
    callers: [],
    risk: 'internal',
    args: [],
  },
  SET_TUTORIAL_ENABLED: {
    callers: ['ui'],
    risk: 'internal',
    args: ['enabled'],
  },
  RESET_TUTORIAL: {
    callers: ['ui'],
    risk: 'internal',
    args: [],
  },
  SET_TUTORIAL_SCREEN_UNDERSTOOD: {
    callers: ['ui'],
    risk: 'internal',
    args: ['screenId', 'understood'],
  },
  TRIGGER_PIRATE_AMBUSH: {
    callers: [],
    risk: 'internal',
    args: [],
  },
  UNDOCK_TO_ORBIT: {
    callers: ['ui', 'starbot', 'autobot'],
    risk: 'navigate',
    args: [],
  },
  UPDATE_AUTOBOT_ORDERS: {
    callers: ['starbot', 'autobot'],
    risk: 'internal',
    args: [
      'minEnergyReserve',
      'scanSystems',
      'scanBodies',
      'bodyFilter',
      'stopOnSafeBody',
      'stopOnUnsafeBody',
      'maxHops',
    ],
  },
} as const satisfies { readonly [T in GameAction['type']]: CommandSpec<T> };
