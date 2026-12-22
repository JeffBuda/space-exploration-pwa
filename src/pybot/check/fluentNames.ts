/**
 * Module, member, and script-target capability tables for `pybot.fluent.v1`
 * (`ship`, `probe`, and shared `notes`). Imported by `src/pybot/check/names.ts`
 * and `src/pybot/vm/modules.ts` to keep `names.ts` under the 250-line budget.
 */

export type ScriptTarget = 'ship' | 'probe';

export const FLUENT_NOTES_MEMBERS: readonly string[] = Object.freeze([
  'read',
  'write',
  'delete',
  'write_if_max',
  'increment',
]);

export const FLUENT_SHIP_CARGO_MEMBERS: readonly string[] = Object.freeze([
  'amount',
  'free_space',
  'sell_all',
  'mine_until',
]);

export const FLUENT_SHIP_EXCHANGE_MEMBERS: readonly string[] = Object.freeze([
  'is_open',
  'highest_bid',
  'quote',
  'trade',
]);

export const FLUENT_SHIP_FLIGHT_MEMBERS: readonly string[] = Object.freeze([
  'handle_minigame',
  'handle_interrupts',
  'first_action',
  'dock_if_possible',
  'undock_if_docked',
  'survey_system',
  'travel_to',
  'nearest_port',
  'can_afford_trip',
  'fast_forward',
]);

export const FLUENT_PROBE_LOG_MEMBERS: readonly string[] = Object.freeze(['info', 'warn', 'error']);

export const FLUENT_PROBE_RECON_MEMBERS: readonly string[] = Object.freeze([
  'status',
  'current_system',
  'remaining_range',
  'scan_system_and_bodies',
  'advance',
  'first_action',
]);

export const FLUENT_MODULE_MEMBERS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  'pybot.fluent': Object.freeze(['v1']),
  'pybot.fluent.v1': Object.freeze(['notes', 'ship', 'probe']),
  'pybot.fluent.v1.notes': FLUENT_NOTES_MEMBERS,
  'pybot.fluent.v1.ship': Object.freeze(['cargo', 'exchange', 'flight', 'notes']),
  'pybot.fluent.v1.ship.notes': FLUENT_NOTES_MEMBERS,
  'pybot.fluent.v1.ship.cargo': FLUENT_SHIP_CARGO_MEMBERS,
  'pybot.fluent.v1.ship.exchange': FLUENT_SHIP_EXCHANGE_MEMBERS,
  'pybot.fluent.v1.ship.flight': FLUENT_SHIP_FLIGHT_MEMBERS,
  'pybot.fluent.v1.probe': Object.freeze(['log', 'notes', 'recon']),
  'pybot.fluent.v1.probe.notes': FLUENT_NOTES_MEMBERS,
  'pybot.fluent.v1.probe.log': FLUENT_PROBE_LOG_MEMBERS,
  'pybot.fluent.v1.probe.recon': FLUENT_PROBE_RECON_MEMBERS,
});

const SUBMODULE_ALIASES: Readonly<Record<string, string>> = Object.freeze({
  'pybot.fluent.v1.ship.notes': 'pybot.fluent.v1.notes',
  'pybot.fluent.v1.probe.notes': 'pybot.fluent.v1.notes',
});

/** Canonicalizes re-exported fluent submodules (`ship.notes` / `probe.notes` -> `pybot.fluent.v1.notes`). */
export function canonicalModuleName(moduleName: string): string {
  return SUBMODULE_ALIASES[moduleName] ?? moduleName;
}

export function isFluentNotesModule(moduleName: string): boolean {
  return canonicalModuleName(moduleName) === 'pybot.fluent.v1.notes';
}

const SHIP_ONLY_MODULES: readonly string[] = Object.freeze([
  'pybot.state',
  'pybot.commands',
  'pybot.queries',
  'pybot.helpers',
  'pybot.fluent.v1.ship',
  'pybot.fluent.v1.ship.notes',
  'pybot.fluent.v1.ship.cargo',
  'pybot.fluent.v1.ship.exchange',
  'pybot.fluent.v1.ship.flight',
]);

const PROBE_ONLY_MODULES: readonly string[] = Object.freeze([
  'pybot.telemetry',
  'pybot.sensors',
  'pybot.nav',
  'pybot.log',
  'pybot.fluent.v1.probe',
  'pybot.fluent.v1.probe.notes',
  'pybot.fluent.v1.probe.log',
  'pybot.fluent.v1.probe.recon',
]);

const SHARED_ROOT_MEMBERS: readonly string[] = Object.freeze(['memory', 'debug', 'fluent']);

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
  const child = `${moduleName}.${member}`;
  const childTarget = moduleTargetOf(child);
  if (childTarget !== 'shared') {
    return childTarget;
  }
  if (moduleName === 'pybot' && !SHARED_ROOT_MEMBERS.includes(member)) {
    return 'ship';
  }
  return 'shared';
}

export function targetLabel(target: ScriptTarget): string {
  return target === 'ship' ? 'Ship AutoPylot' : 'Recon Probe';
}
