import type { GameAction } from '@/engine/gameStateMachine.types';

/** The Python type a verb argument must have. A bool counts as an int, as it does in Python. */
export type ArgKind = 'str' | 'int';

export interface VerbParam {
  readonly name: string;
  readonly kind: ArgKind;
}

/** A verb argument as the VM passes it on: text, or a whole number. */
export type CommandArg = string | number;

/**
 * One engine action a verb may plan. `fromParams` maps an argument name of the playkit ledger intent to the verb
 * parameter that supplies it. `fixed` holds the values the verb always sends, such as the direction of a trade.
 */
export interface VerbCandidate {
  readonly action: GameAction['type'];
  readonly fromParams: Readonly<Record<string, string>>;
  readonly fixed: Readonly<Record<string, string | number | boolean>>;
}

export interface VerbSpec {
  readonly name: string;
  readonly params: readonly VerbParam[];
  /** Tried in order. The first one that is legal and changes the game is used (dismiss_notice has two). */
  readonly candidates: readonly VerbCandidate[];
}

const str = (name: string): VerbParam => ({ name, kind: 'str' });
const int = (name: string): VerbParam => ({ name, kind: 'int' });

function plans(
  action: GameAction['type'],
  fromParams: Readonly<Record<string, string>> = {},
  fixed: Readonly<Record<string, string | number | boolean>> = {}
): VerbCandidate {
  return { action, fromParams, fixed };
}

function verb(
  name: string,
  params: readonly VerbParam[],
  ...candidates: readonly VerbCandidate[]
): VerbSpec {
  return { name, params, candidates };
}

/** The player verbs (API.md section 1), in the order `legal` lists them. Each binds engine actions, never a payload. */
export const VERB_SPECS: readonly VerbSpec[] = Object.freeze([
  verb('warp', [], plans('ENGAGE_WARP')),
  verb('dock', [], plans('ENTER_SPACEPORT')),
  verb('undock', [], plans('UNDOCK_TO_ORBIT')),
  verb('skip_time', [int('tier')], plans('TIME_SKIP_CLICK', { comboTier: 'tier' })),
  verb('plot_route', [str('system_id')], plans('PLOT_ROUTE_NODE', { nodeId: 'system_id' })),
  verb('clear_route', [], plans('CLEAR_ROUTE')),
  verb('save_route', [], plans('SAVE_ROUTE_SLOT')),
  verb('load_route', [], plans('LOAD_ROUTE_SLOT')),
  verb('scan_system', [], plans('SCAN_CURRENT_SYSTEM')),
  verb(
    'chart_edge',
    [str('system_id')],
    plans('CHART_FRONTIER_EDGE', { frontierNodeId: 'system_id' })
  ),
  verb('close_discovery', [], plans('ACK_DISCOVERY')),
  verb('orbit', [str('body_id')], plans('SELECT_BODY', { bodyId: 'body_id' })),
  verb('scan_body', [str('body_id')], plans('START_OR_ADVANCE_SCAN', { bodyId: 'body_id' })),
  verb('land', [], plans('APPROACH_LANDING')),
  verb(
    'select_mining_element',
    [str('symbol')],
    plans('SELECT_MINING_ELEMENT', { elementSymbol: 'symbol' })
  ),
  verb('take_off', [], plans('TAKE_OFF')),
  verb('back_to_system', [], plans('BACK_TO_SYSTEM')),
  verb('enter_market', [], plans('ENTER_MARKET')),
  verb('leave_market', [], plans('LEAVE_MARKET')),
  verb(
    'buy',
    [str('symbol'), int('qty')],
    plans('EXECUTE_TRADE', { symbol: 'symbol', quantity: 'qty' }, { direction: 'BUY' })
  ),
  verb(
    'sell',
    [str('symbol'), int('qty')],
    plans('EXECUTE_TRADE', { symbol: 'symbol', quantity: 'qty' }, { direction: 'SELL' })
  ),
  verb('enter_job_board', [], plans('ENTER_JOB_BOARD')),
  verb('leave_job_board', [], plans('LEAVE_JOB_BOARD')),
  verb('accept_contract', [str('id')], plans('ACCEPT_CONTRACT', { contractId: 'id' })),
  verb('complete_contract', [str('id')], plans('COMPLETE_CONTRACT', { contractId: 'id' })),
  verb('enter_bank', [], plans('ENTER_BANK')),
  verb('leave_bank', [], plans('LEAVE_BANK')),
  verb('take_loan', [str('offer_id')], plans('TAKE_LOAN', { offerId: 'offer_id' })),
  verb('payoff_loan', [str('id')], plans('PAYOFF_LOAN', { loanId: 'id' })),
  verb('buy_probe', [str('tier')], plans('BUY_PROBE', { tierId: 'tier' })),
  verb(
    'launch_probe',
    [str('tier'), str('direction')],
    plans('LAUNCH_PROBE', { tierId: 'tier', direction: 'direction' })
  ),
  verb(
    'dismiss_notice',
    [],
    plans('DISMISS_EXPIRED_CONTRACT_NOTICE'),
    plans('DISMISS_PROBE_NOTICE')
  ),
  verb('assist', [], plans('MINIGAME_ASSIST')),
  verb('acknowledge_result', [], plans('MINIGAME_ACKNOWLEDGE_RESULT')),
  verb('acknowledge_toll', [], plans('ACKNOWLEDGE_PIRATE_LOSS')),
]);

/** Names Check reserves as verbs that are not yet runnable in the VM (empty once all v1 verbs are wired). */
export const DEFERRED_VERBS: readonly string[] = Object.freeze([]);

const HERE_PARAMS: readonly { readonly verb: string; readonly param: string }[] = Object.freeze([
  { verb: 'chart_edge', param: 'system_id' },
]);

/** The `str` parameter that must name the ship's own system, for a verb that scans from inside a system only. */
export function hereParamOf(spec: VerbSpec): string | undefined {
  return HERE_PARAMS.find((entry) => entry.verb === spec.name)?.param;
}

export function findVerb(name: string): VerbSpec | undefined {
  return VERB_SPECS.find((spec) => spec.name === name);
}

export function verbNames(): readonly string[] {
  return [...VERB_SPECS.map((spec) => spec.name), ...DEFERRED_VERBS];
}

export function isVerbName(name: string): boolean {
  return verbNames().includes(name);
}

export function isDeferredVerb(name: string): boolean {
  return DEFERRED_VERBS.includes(name);
}
