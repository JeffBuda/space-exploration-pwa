/**
 * Command registry (PB-012): one entry per GameAction type, saying who may call it, how much it
 * risks, which payload keys it carries and its PyBot name. Legality and planning stay in the
 * playkit ledger (INTENT_LEDGER).
 */
import type { GameAction } from './gameStateMachine.types';
import { INTERNAL_COMMANDS } from './commandsInternal';

/** Who dispatches an action: the UI or StarBot's planners. */
export type CommandCaller = 'ui' | 'starbot';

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
  /** The Python name(s). Absent means PyBot may not call the action (default deny, PB-100). */
  readonly pybot?: string | readonly string[];
}

export const COMMANDS = {
  ...INTERNAL_COMMANDS,
  ACCEPT_CONTRACT: {
    callers: ['ui', 'starbot'],
    risk: 'spend',
    args: ['contract'],
    pybot: 'accept_contract',
  },
  ACKNOWLEDGE_PIRATE_LOSS: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: ['destinationHasSpaceport'],
    pybot: 'acknowledge_toll',
  },
  NOTE_CREATE: { callers: ['ui', 'starbot'], risk: 'internal', args: ['title', 'body'] },
  NOTE_UPDATE: { callers: ['ui'], risk: 'internal', args: ['id', 'patch'] },
  NOTE_DELETE: { callers: ['ui'], risk: 'internal', args: ['id'] },
  HACK_BOT_ARM: {
    callers: ['ui', 'starbot'],
    risk: 'internal',
    args: ['botId', 'source', 'isRestoredDefault'],
  },
  HACK_BOT_COPY_TO_NOTE: {
    callers: ['ui', 'starbot'],
    risk: 'internal',
    args: ['botId', 'currentEditorSource'],
  },
  HACK_BOT_BREACH: { callers: ['ui', 'starbot'], risk: 'internal', args: ['botId'] },
  HACK_BOT_SET_SETTLEMENT: {
    callers: ['ui', 'starbot'],
    risk: 'internal',
    args: ['botId', 'settlement'],
  },
  HACK_BOT_PAUSE: { callers: ['ui', 'starbot'], risk: 'internal', args: ['botId'] },
  HACK_BOT_RESUME: { callers: ['ui', 'starbot'], risk: 'internal', args: ['botId'] },
  ACK_DISCOVERY: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: [],
    pybot: 'close_discovery',
  },
  APPROACH_LANDING: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: [],
    pybot: 'land',
  },
  BACK_TO_SYSTEM: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: [],
    pybot: 'back_to_system',
  },
  BUY_PROBE: {
    callers: ['ui', 'starbot'],
    risk: 'spend',
    args: ['tierId'],
    pybot: 'buy_probe',
  },
  CHART_FRONTIER_EDGE: {
    callers: ['starbot'],
    risk: 'navigate',
    args: ['frontierNodeId'],
    pybot: 'chart_edge',
  },
  CLEAR_ROUTE: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: [],
    pybot: 'clear_route',
  },
  COMPLETE_CONTRACT: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: ['contractId'],
    pybot: 'complete_contract',
  },
  DISMISS_EXPIRED_CONTRACT_NOTICE: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: ['contractId'],
    pybot: 'dismiss_notice',
  },
  DISMISS_PROBE_NOTICE: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: [],
    pybot: 'dismiss_notice',
  },
  ENGAGE_WARP: {
    callers: ['ui', 'starbot'],
    risk: 'spend',
    args: ['firstLegEnergyCost', 'firstLegSeconds'],
    pybot: 'warp',
  },
  ENTER_BANK: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: [],
    pybot: 'enter_bank',
  },
  ENTER_JOB_BOARD: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: [],
    pybot: 'enter_job_board',
  },
  ENTER_MARKET: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: [],
    pybot: 'enter_market',
  },
  ENTER_SPACEPORT: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: ['hasSpaceport'],
    pybot: 'dock',
  },
  EXECUTE_TRADE: {
    callers: ['ui', 'starbot'],
    risk: 'spend',
    args: ['direction', 'symbol', 'quantity', 'price', 'atomicNumber'],
    pybot: ['buy', 'sell'],
  },
  LAUNCH_PROBE: {
    callers: ['ui', 'starbot'],
    risk: 'spend',
    args: ['tierId', 'direction', 'source', 'scriptName'],
    pybot: 'launch_probe',
  },
  LEAVE_BANK: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: [],
    pybot: 'leave_bank',
  },
  LEAVE_JOB_BOARD: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: [],
    pybot: 'leave_job_board',
  },
  LEAVE_MARKET: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: [],
    pybot: 'leave_market',
  },
  LOAD_ROUTE_SLOT: {
    callers: ['starbot'],
    risk: 'navigate',
    args: [],
    pybot: 'load_route',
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
    pybot: 'assist',
  },
  PAYOFF_LOAN: {
    callers: ['ui', 'starbot'],
    risk: 'spend',
    args: ['loanId'],
    pybot: 'payoff_loan',
  },
  PLOT_ROUTE_NODE: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: ['nodeId'],
    pybot: 'plot_route',
  },
  SAVE_ROUTE_SLOT: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: [],
    pybot: 'save_route',
  },
  SCAN_CURRENT_SYSTEM: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: [],
    pybot: 'scan_system',
  },
  SELECT_BODY: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: ['bodyId'],
    pybot: 'orbit',
  },
  SELECT_MINING_ELEMENT: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: ['elementSymbol'],
    pybot: 'select_mining_element',
  },
  START_OR_ADVANCE_SCAN: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: ['bodyId'],
    pybot: 'scan_body',
  },
  TAKE_LOAN: {
    callers: ['ui', 'starbot'],
    risk: 'spend',
    args: ['offerId'],
    pybot: 'take_loan',
  },
  TAKE_OFF: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: [],
    pybot: 'take_off',
  },
  TIME_SKIP_CLICK: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: ['comboTier', 'destinationHasSpaceport'],
    pybot: 'skip_time',
  },
  UNDOCK_TO_ORBIT: {
    callers: ['ui', 'starbot'],
    risk: 'navigate',
    args: [],
    pybot: 'undock',
  },
} as const satisfies { readonly [T in GameAction['type']]: CommandSpec<T> };
