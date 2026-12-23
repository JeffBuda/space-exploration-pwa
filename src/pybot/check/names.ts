import { lookup } from '../../lib/records';
import { verbNames } from '../verbs/table';
import { ENUM_NAMES } from './enums';
import { FLUENT_MODULE_MEMBERS, V1_SUBMODULES } from './fluentNames';

export {
  canonicalModuleName,
  FLUENT_MODULE_MEMBERS,
  isFluentNotesModule,
  memberTargetOf,
  moduleTargetOf,
  targetLabel,
  type ScriptTarget,
} from './fluentNames';

/**
 * The names Check resolves (PLAN.md §4.1). Only Python builtins are ambient; all host records, verbs, helpers,
 * native queries, string enums, and Phase 1 virtual library functions require an explicit import.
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

/** The player verbs (API.md section 1), from the verb table. Each is a host name, so a script cannot assign it. */
export const VERBS: readonly string[] = Object.freeze(verbNames());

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
  'isinstance',
  'print',
]);

/** LANGUAGE.md section 5: named in the refusal, so a player who types one is told why it is not there. */
export const UNAVAILABLE_BUILTINS: readonly string[] = Object.freeze([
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
  'survey',
  'mine',
  'trade',
  'travel',
]);

const NATIVE_QUERIES: readonly string[] = Object.freeze([
  'route_cost',
  'route_seconds',
  'reachable',
  'nearest_port',
  'best_sell',
  'cargo_value',
  'energy_for',
  'next_hop',
  'safe_reachable',
  'safe_next_hop',
  'safe_energy_for',
  'safe_route_seconds',
  'transit_expense',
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

export const PYBOT_SUBMODULES: readonly string[] = Object.freeze([
  'v1',
  'enums',
  'telemetry',
  'sensors',
  'nav',
  'log',
  'memory',
  'debug',
  'commands',
  'queries',
  'helpers',
  'state',
]);

export const PYBOT_TELEMETRY_MEMBERS: readonly string[] = Object.freeze([
  'ping_status',
  'remaining_range',
  'visited_systems',
  'current_node',
]);

export const PYBOT_SENSORS_MEMBERS: readonly string[] = Object.freeze([
  'scan_system',
  'scan_body',
  'catalog_elements',
  'known_bodies',
]);

export const PYBOT_NAV_MEMBERS: readonly string[] = Object.freeze([
  'next_hop_toward',
  'available_bearings',
  'can_afford_hop',
]);

export const PYBOT_LOG_MEMBERS: readonly string[] = Object.freeze(['emit']);

export const PYBOT_MEMORY_MEMBERS: readonly string[] = Object.freeze(['get', 'set']);

export const PYBOT_DEBUG_MEMBERS: readonly string[] = Object.freeze([
  'breakpoint',
  'watch',
  'dump_memory',
]);

export const PYBOT_V1_MEMBERS: readonly string[] = Object.freeze([
  ...new Set([
    ...V1_SUBMODULES,
    ...HELPERS,
    ...NATIVE_QUERIES,
    ...VERBS,
    ...HOST_GLOBALS,
    'state',
    'commands',
    'queries',
    'helpers',
    'debug',
    'telemetry',
    'sensors',
    'nav',
    'log',
  ]),
]);

export const PYBOT_MEMBERS: readonly string[] = Object.freeze([
  ...new Set([
    ...PYBOT_SUBMODULES,
    ...ENUM_NAMES,
    ...HELPERS,
    ...NATIVE_QUERIES,
    ...VERBS,
    ...HOST_GLOBALS,
  ]),
]);

/** The modules a script may import (PLAN.md §4.1), and the members each one exposes. */
export const MODULE_MEMBERS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  math: MATH_MEMBERS,
  random: RANDOM_MEMBERS,
  pybot: PYBOT_MEMBERS,
  'pybot.v1': PYBOT_V1_MEMBERS,
  'pybot.v1.state': HOST_GLOBALS,
  'pybot.v1.commands': VERBS,
  'pybot.v1.queries': NATIVE_QUERIES,
  'pybot.v1.helpers': HELPERS,
  'pybot.v1.debug': PYBOT_DEBUG_MEMBERS,
  'pybot.v1.telemetry': PYBOT_TELEMETRY_MEMBERS,
  'pybot.v1.sensors': PYBOT_SENSORS_MEMBERS,
  'pybot.v1.nav': PYBOT_NAV_MEMBERS,
  'pybot.v1.log': PYBOT_LOG_MEMBERS,
  'pybot.telemetry': PYBOT_TELEMETRY_MEMBERS,
  'pybot.sensors': PYBOT_SENSORS_MEMBERS,
  'pybot.nav': PYBOT_NAV_MEMBERS,
  'pybot.log': PYBOT_LOG_MEMBERS,
  'pybot.memory': PYBOT_MEMORY_MEMBERS,
  'pybot.debug': PYBOT_DEBUG_MEMBERS,
  'pybot.commands': VERBS,
  'pybot.queries': NATIVE_QUERIES,
  'pybot.helpers': HELPERS,
  'pybot.state': HOST_GLOBALS,
  ...FLUENT_MODULE_MEMBERS,
});

/** Names that a script may read with no import or binding of its own: Python builtins only. */
export const ALWAYS_IN_SCOPE: readonly string[] = Object.freeze([...ALLOWED_BUILTINS]);

/** Names a script may not assign: the host globals and the verbs (PB-144). */
export const RESERVED_NAMES: readonly string[] = Object.freeze([...HOST_GLOBALS, ...VERBS]);

/** Ordered table mapping un-imported PyBot symbols to the module a player should import them from. */
const IMPORT_SUGGESTION_GROUPS: readonly (readonly [string, readonly string[]])[] = Object.freeze([
  ['pybot.v1', ENUM_NAMES],
  ['pybot.v1', HELPERS],
  ['pybot.v1', NATIVE_QUERIES],
  ['pybot.v1', HOST_GLOBALS],
  ['pybot.v1', VERBS],
  ['pybot.v1', V1_SUBMODULES],
  ['pybot.telemetry', PYBOT_TELEMETRY_MEMBERS],
  ['pybot.sensors', PYBOT_SENSORS_MEMBERS],
  ['pybot.nav', PYBOT_NAV_MEMBERS],
  ['pybot.log', PYBOT_LOG_MEMBERS],
  ['pybot.memory', PYBOT_MEMORY_MEMBERS],
  ['pybot.debug', PYBOT_DEBUG_MEMBERS],
  ['pybot', PYBOT_SUBMODULES],
]);

/** Returns the module name to suggest importing `name` from, or undefined if `name` is not a PyBot symbol. */
export function importSuggestionOf(name: string): string | undefined {
  return IMPORT_SUGGESTION_GROUPS.find(([, names]) => names.includes(name))?.[0];
}

/** The members a whitelisted module exposes; empty for any other module name. */
export function membersOf(module: string): readonly string[] {
  return lookup(MODULE_MEMBERS, module) ?? [];
}

export function isImportable(module: string): boolean {
  return lookup(MODULE_MEMBERS, module) !== undefined;
}

export function isPyBotSubmodule(name: string): boolean {
  return PYBOT_SUBMODULES.includes(name);
}

/** Returns the child module name if `parent.attr` is itself an importable submodule. */
export function submoduleOf(parent: string, attr: string): string | undefined {
  const child = `${parent}.${attr}`;
  if (isImportable(child)) {
    return child;
  }
  return parent === 'pybot' && ENUM_NAMES.includes(attr) ? `pybot.v1.${attr}` : undefined;
}
