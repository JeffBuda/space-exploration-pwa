import { lookup } from '../../lib/records';
import { ENUM_CANONICAL_ALIASES, ENUM_MODULE_MEMBERS, ENUM_NAMES } from './enums';

/**
 * Module, member, and script-target capability tables for the unified `pybot.v1` PlayKit
 * namespaces (`cargo`, `exchange`, `flight`, `notes`, `probe`, `enums`). Imported by
 * `src/pybot/check/names.ts` and `src/pybot/vm/modules.ts` to keep `names.ts` compact.
 */

export type ScriptTarget = 'ship' | 'probe';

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

export const V1_SUBMODULES: readonly string[] = Object.freeze([
  'enums',
  ...ENUM_NAMES,
  'notes',
  'cargo',
  'exchange',
  'flight',
  'probe',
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
});

const SUBMODULE_ALIASES: Readonly<Record<string, string>> = Object.freeze({
  ...ENUM_CANONICAL_ALIASES,
  'pybot.v1.probe.notes': 'pybot.v1.notes',
  'pybot.v1.state': 'pybot.state',
  'pybot.v1.commands': 'pybot.commands',
  'pybot.v1.queries': 'pybot.queries',
  'pybot.v1.helpers': 'pybot.helpers',
  'pybot.v1.debug': 'pybot.debug',
  'pybot.v1.telemetry': 'pybot.telemetry',
  'pybot.v1.sensors': 'pybot.sensors',
  'pybot.v1.nav': 'pybot.nav',
  'pybot.v1.log': 'pybot.log',
});

/** Canonicalizes re-exported v1 submodules (e.g. `pybot.v1.probe.notes` -> `pybot.v1.notes`). */
export function canonicalModuleName(moduleName: string): string {
  return lookup(SUBMODULE_ALIASES, moduleName) ?? moduleName;
}

export function isFluentNotesModule(moduleName: string): boolean {
  return canonicalModuleName(moduleName) === 'pybot.v1.notes';
}

const SHIP_ONLY_MODULES: readonly string[] = Object.freeze([
  'pybot.state',
  'pybot.commands',
  'pybot.queries',
  'pybot.helpers',
  'pybot.v1.state',
  'pybot.v1.commands',
  'pybot.v1.queries',
  'pybot.v1.helpers',
  'pybot.v1.cargo',
  'pybot.v1.exchange',
  'pybot.v1.flight',
]);

const PROBE_ONLY_MODULES: readonly string[] = Object.freeze([
  'pybot.telemetry',
  'pybot.sensors',
  'pybot.nav',
  'pybot.log',
  'pybot.v1.telemetry',
  'pybot.v1.sensors',
  'pybot.v1.nav',
  'pybot.v1.log',
  'pybot.v1.probe',
  'pybot.v1.probe.notes',
  'pybot.v1.probe.log',
  'pybot.v1.probe.recon',
]);

const SHARED_ROOT_MEMBERS: readonly string[] = Object.freeze([
  'memory',
  'debug',
  'v1',
  'enums',
  'notes',
  ...ENUM_NAMES,
]);

/** Capability target required to import `moduleName`: `'ship'`, `'probe'`, or `'shared'`. */
export function moduleTargetOf(moduleName: string): ScriptTarget | 'shared' {
  if (SHIP_ONLY_MODULES.includes(moduleName)) {
    return 'ship';
  }
  return PROBE_ONLY_MODULES.includes(moduleName) ? 'probe' : 'shared';
}

/** Capability target required to import `member` from `moduleName`. */
export function memberTargetOf(moduleName: string, member: string): ScriptTarget | 'shared' {
  const modTarget = moduleTargetOf(moduleName);
  if (modTarget !== 'shared') {
    return modTarget;
  }
  if (moduleName === 'pybot' || moduleName === 'pybot.v1') {
    if (SHARED_ROOT_MEMBERS.includes(member)) {
      return 'shared';
    }
    const subTarget = moduleTargetOf(`${moduleName}.${member}`);
    return subTarget === 'probe' ? 'probe' : 'ship';
  }
  return 'shared';
}

export function targetLabel(target: ScriptTarget): string {
  return target === 'ship' ? 'Ship AutoPylot' : 'Recon Probe';
}
