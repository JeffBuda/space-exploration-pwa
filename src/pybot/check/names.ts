import { lookup } from '../../lib/records';

/**
 * The names Check resolves. Host globals and verbs are always in scope and cannot be assigned; helpers and native
 * queries live in the pybot module and need an import line (PB-144); math and random expose only the members
 * LANGUAGE.md section 6 lists (PB-138). Sources: API.md sections 1 to 3 and LANGUAGE.md sections 4 and 5.
 */

export const HOST_GLOBALS: readonly string[] = Object.freeze([
  'ship',
  'system',
  'universe',
  'market',
  'contracts',
  'loans',
  'probes',
  'codex',
  'finances',
  'clock',
  'minigame',
  'legal',
  'memory',
]);

/** The player verbs (API.md section 1). Each is a host name, so a script cannot assign it. */
export const VERBS: readonly string[] = Object.freeze([
  'plot_route',
  'clear_route',
  'save_route',
  'load_route',
  'warp',
  'scan_system',
  'chart_edge',
  'close_discovery',
  'orbit',
  'scan_body',
  'land',
  'mine',
  'take_off',
  'skip_time',
  'back_to_system',
  'dock',
  'enter_market',
  'leave_market',
  'buy',
  'sell',
  'enter_job_board',
  'leave_job_board',
  'accept_contract',
  'complete_contract',
  'enter_bank',
  'leave_bank',
  'take_loan',
  'payoff_loan',
  'buy_probe',
  'launch_probe',
  'dismiss_notice',
  'assist',
  'acknowledge_result',
  'acknowledge_toll',
]);

export const ALLOWED_BUILTINS: readonly string[] = Object.freeze([
  'len',
  'abs',
  'min',
  'max',
  'sum',
  'range',
  'sorted',
  'int',
  'float',
  'str',
  'bool',
  'round',
  'list',
  'dict',
  'tuple',
  'any',
  'all',
  'zip',
  'reversed',
  'enumerate',
  'print',
]);

/** LANGUAGE.md section 5: named in the refusal, so a player who types one is told why it is not there. */
export const UNAVAILABLE_BUILTINS: readonly string[] = Object.freeze([
  'isinstance',
  'type',
  'getattr',
  'eval',
  'exec',
  'open',
  'input',
  '__import__',
  'globals',
  'locals',
  'vars',
  'dir',
  'id',
  'hash',
  'compile',
]);

const HELPERS: readonly string[] = Object.freeze([
  'sort_by',
  'max_by',
  'min_by',
  'survey_step',
  'mine_step',
  'trade_step',
  'travel_step',
  'minigame_step',
]);

const NATIVE_QUERIES: readonly string[] = Object.freeze([
  'route_cost',
  'route_seconds',
  'reachable',
  'nearest_port',
  'best_sell',
  'cargo_value',
  'energy_for',
]);

const MATH_MEMBERS: readonly string[] = Object.freeze([
  'floor',
  'ceil',
  'sqrt',
  'fabs',
  'inf',
  'pi',
]);

const RANDOM_MEMBERS: readonly string[] = Object.freeze([
  'random',
  'uniform',
  'randint',
  'randrange',
  'choice',
  'shuffle',
  'sample',
]);

export const PYBOT_MEMBERS: readonly string[] = Object.freeze([...HELPERS, ...NATIVE_QUERIES]);

/** The modules a script may import (PB-048, PB-144), and the members each one exposes. */
export const MODULE_MEMBERS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  math: MATH_MEMBERS,
  random: RANDOM_MEMBERS,
  pybot: PYBOT_MEMBERS,
});

/** Names that a script may read with no binding of its own. */
export const ALWAYS_IN_SCOPE: readonly string[] = Object.freeze([
  ...HOST_GLOBALS,
  ...VERBS,
  ...ALLOWED_BUILTINS,
]);

/** Names a script may not assign: the host globals and the verbs (PB-144). */
export const RESERVED_NAMES: readonly string[] = Object.freeze([...HOST_GLOBALS, ...VERBS]);

/** The members a whitelisted module exposes; empty for any other module name. */
export function membersOf(module: string): readonly string[] {
  return lookup(MODULE_MEMBERS, module) ?? [];
}

export function isImportable(module: string): boolean {
  return lookup(MODULE_MEMBERS, module) !== undefined;
}
