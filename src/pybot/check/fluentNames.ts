import { lookup } from '../../lib/records';
import { ENUM_MODULE_MEMBERS, ENUM_NAMES, enumTargetOf } from './enums';

/**
 * Module, member, and script-target capability tables for the unified `pybot.v1` PlayKit
 * namespaces (`cargo`, `exchange`, `flight`, `notes`, `probe`, `freighter`, `enums`). Imported by
 * `src/pybot/check/names.ts` and `src/pybot/vm/modules.ts` to keep `names.ts` compact.
 */

export type ScriptTarget = 'ship' | 'probe' | 'freighter';

export const V1_NOTES_MEMBERS: readonly string[] = Object.freeze([
  'read',
  'write',
  'delete',
  'write_if_max',
  'increment',
]);

export const V1_CARGO_MEMBERS: readonly string[] = Object.freeze([
  'amount',
  'free_space',
  'sell_all',
  'mine',
]);

export const V1_EXCHANGE_MEMBERS: readonly string[] = Object.freeze([
  'is_open',
  'highest_bid',
  'quote',
  'trade',
]);

export const V1_FLIGHT_MEMBERS: readonly string[] = Object.freeze([
  'handle_interrupts',
  'first_action',
  'dock_if_possible',
  'undock_if_docked',
  'survey',
  'travel',
  'nearest_port',
  'can_afford_trip',
  'fast_forward',
]);

export const V1_PROBE_LOG_MEMBERS: readonly string[] = Object.freeze(['info', 'warn', 'error']);

export const V1_PROBE_RECON_MEMBERS: readonly string[] = Object.freeze([
  'status',
  'current_system',
  'remaining_range',
  'scan_system_and_bodies',
  'advance',
  'first_action',
]);

export const V1_FREIGHTER_LOG_MEMBERS: readonly string[] = Object.freeze(['info', 'warn', 'error']);

export const V1_FREIGHTER_ROUTE_MEMBERS: readonly string[] = Object.freeze([
  'here',
  'lanes',
  'seconds_to',
  'depart',
  'first_action',
]);

export const V1_FREIGHTER_TRADE_MEMBERS: readonly string[] = Object.freeze([
  'cargo',
  'quote',
  'held',
  'free_space',
  'buy',
  'sell',
  'sell_all',
]);

export const V1_SUBMODULES: readonly string[] = Object.freeze([
  'enums',
  ...ENUM_NAMES,
  'notes',
  'cargo',
  'exchange',
  'flight',
  'debug',
  'probe',
  'freighter',
]);

export const FLUENT_MODULE_MEMBERS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  ...ENUM_MODULE_MEMBERS,
  'pybot.v1.notes': V1_NOTES_MEMBERS,
  'pybot.v1.cargo': V1_CARGO_MEMBERS,
  'pybot.v1.exchange': V1_EXCHANGE_MEMBERS,
  'pybot.v1.flight': V1_FLIGHT_MEMBERS,
  'pybot.v1.probe': Object.freeze(['log', 'notes', 'recon']),
  'pybot.v1.probe.notes': V1_NOTES_MEMBERS,
  'pybot.v1.probe.log': V1_PROBE_LOG_MEMBERS,
  'pybot.v1.probe.recon': V1_PROBE_RECON_MEMBERS,
  'pybot.v1.freighter': Object.freeze(['log', 'notes', 'route', 'trade']),
  'pybot.v1.freighter.notes': V1_NOTES_MEMBERS,
  'pybot.v1.freighter.log': V1_FREIGHTER_LOG_MEMBERS,
  'pybot.v1.freighter.route': V1_FREIGHTER_ROUTE_MEMBERS,
  'pybot.v1.freighter.trade': V1_FREIGHTER_TRADE_MEMBERS,
});

const SUBMODULE_ALIASES: Readonly<Record<string, string>> = Object.freeze({
  'pybot.v1.probe.notes': 'pybot.v1.notes',
  'pybot.v1.freighter.notes': 'pybot.v1.notes',
});

/** Canonicalizes re-exported v1 submodules (e.g. `pybot.v1.probe.notes` -> `pybot.v1.notes`). */
export function canonicalModuleName(moduleName: string): string {
  return lookup(SUBMODULE_ALIASES, moduleName) ?? moduleName;
}

export function isFluentNotesModule(moduleName: string): boolean {
  return canonicalModuleName(moduleName) === 'pybot.v1.notes';
}

const SHIP_ONLY_MODULES: readonly string[] = Object.freeze([
  'pybot.v1.cargo',
  'pybot.v1.exchange',
  'pybot.v1.flight',
]);

const PROBE_ONLY_MODULES: readonly string[] = Object.freeze([
  'pybot.v1.probe',
  'pybot.v1.probe.notes',
  'pybot.v1.probe.log',
  'pybot.v1.probe.recon',
]);

const FREIGHTER_ONLY_MODULES: readonly string[] = Object.freeze([
  'pybot.v1.freighter',
  'pybot.v1.freighter.notes',
  'pybot.v1.freighter.log',
  'pybot.v1.freighter.route',
  'pybot.v1.freighter.trade',
]);

const SHARED_ROOT_MEMBERS: readonly string[] = Object.freeze(['memory', 'debug', 'enums', 'notes']);

/** Capability target required to import `moduleName`: `'ship'`, `'probe'`, `'freighter'`, or `'shared'`. */
export function moduleTargetOf(moduleName: string): ScriptTarget | 'shared' {
  if (SHIP_ONLY_MODULES.includes(moduleName)) {
    return 'ship';
  }
  if (PROBE_ONLY_MODULES.includes(moduleName)) {
    return 'probe';
  }
  return FREIGHTER_ONLY_MODULES.includes(moduleName) ? 'freighter' : 'shared';
}

/** Capability target required to import `member` from `moduleName`. */
export function memberTargetOf(moduleName: string, member: string): ScriptTarget | 'shared' {
  const modTarget = moduleTargetOf(moduleName);
  if (modTarget !== 'shared') {
    return modTarget;
  }
  const enumTarget =
    moduleName === 'pybot.v1' || moduleName === 'pybot.v1.enums' ? enumTargetOf(member) : undefined;
  if (enumTarget !== undefined) {
    return enumTarget;
  }
  if (moduleName === 'pybot.v1') {
    if (SHARED_ROOT_MEMBERS.includes(member)) {
      return 'shared';
    }
    const subTarget = moduleTargetOf(`${moduleName}.${member}`);
    return subTarget === 'shared' ? 'ship' : subTarget;
  }
  return 'shared';
}

const TARGET_LABELS: Readonly<Record<ScriptTarget, string>> = Object.freeze({
  ship: 'Ship AutoPylot',
  probe: 'Recon Probe',
  freighter: 'Freighter Bot',
});

export function targetLabel(target: ScriptTarget): string {
  return TARGET_LABELS[target];
}
