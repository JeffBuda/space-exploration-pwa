/**
 * Pure AutoPylot Charter & Standing Orders model shared by the drawer UI, StarBot commands,
 * Star Map status pill, and built-in Python presets via `memory`.
 * Mirrors the original AutoBot charter objectives, standing orders, and safety limits 1:1.
 */
import type { PyBotJsonObject, PyBotJsonValue } from '@/engine/gameStateMachine.types';
import { isRecord } from '@/lib/records';

export type AutoPylotObjective =
  'SURVEY_SYSTEMS' | 'SCAN_CURRENT_SYSTEM' | 'SCAN_LOCAL_BODIES' | 'ROUTE_AND_SCAN';

export type AutoPylotBodyFilter = 'ALL' | 'PLANETS_ONLY';

export interface AutoPylotStandingOrders {
  readonly minEnergyReserve: number;
  readonly maxHops: number;
  readonly scanSystems: boolean;
  readonly scanBodies: boolean;
  readonly bodyFilter: AutoPylotBodyFilter;
  readonly stopOnSafeBody: boolean;
  readonly stopOnUnsafeBody: boolean;
  readonly allowMinigameD100: boolean;
}

export interface AutoPylotCharterState {
  readonly objective: AutoPylotObjective;
  readonly targetSystemCount: number;
  readonly targetSystemId: string | null;
  readonly systemsSurveyed: number;
  readonly bodiesScanned: number;
  readonly hopsTaken: number;
  readonly visitedSystems: readonly string[];
  readonly completed: boolean;
  readonly statusReason: string | null;
}

export interface AutoPylotCharterLaunch {
  readonly objective: AutoPylotObjective;
  readonly targetSystemCount?: number;
  readonly targetSystemId?: string | null;
  readonly orders?: Partial<AutoPylotStandingOrders>;
}

export interface AutoPylotStatusSummary {
  readonly statusReason: string | null;
  readonly holding: boolean;
  readonly completed: boolean;
  readonly charter: AutoPylotCharterState | null;
}

export const AUTOPYLOT_LIMITS = {
  maxTargetSystems: 50,
  maxHops: 99,
  maxReserveEnergy: 100,
} as const;

export const DEFAULT_TARGET_SYSTEM_COUNT = 3;

export const DEFAULT_AUTOPYLOT_ORDERS: AutoPylotStandingOrders = Object.freeze({
  minEnergyReserve: 20,
  maxHops: 10,
  scanSystems: true,
  scanBodies: true,
  bodyFilter: 'ALL',
  stopOnSafeBody: false,
  stopOnUnsafeBody: false,
  allowMinigameD100: false,
});

export const AUTOPYLOT_OBJECTIVES: readonly AutoPylotObjective[] = Object.freeze([
  'SURVEY_SYSTEMS',
  'SCAN_CURRENT_SYSTEM',
  'SCAN_LOCAL_BODIES',
  'ROUTE_AND_SCAN',
]);

export const AUTOPYLOT_OBJECTIVE_LABELS: Readonly<Record<AutoPylotObjective, string>> =
  Object.freeze({
    SURVEY_SYSTEMS: 'Survey systems',
    SCAN_CURRENT_SYSTEM: 'Scan current system',
    SCAN_LOCAL_BODIES: 'Scan local bodies',
    ROUTE_AND_SCAN: 'Route & scan',
  });

/** One-word objective names for the AutoPylot HUD row, where space is short. */
export const AUTOPYLOT_OBJECTIVE_SHORT_LABELS: Readonly<Record<AutoPylotObjective, string>> =
  Object.freeze({
    SURVEY_SYSTEMS: 'Survey',
    SCAN_CURRENT_SYSTEM: 'Scan',
    SCAN_LOCAL_BODIES: 'Bodies',
    ROUTE_AND_SCAN: 'Route',
  });

function clampWhole(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.floor(value)));
}

function boolOr(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function stringOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

function objectiveOrDefault(value: unknown): AutoPylotObjective {
  return typeof value === 'string' && AUTOPYLOT_OBJECTIVES.some((item) => item === value)
    ? (value as AutoPylotObjective)
    : 'SURVEY_SYSTEMS';
}

function bodyFilterOrDefault(value: unknown): AutoPylotBodyFilter {
  return value === 'PLANETS_ONLY' ? 'PLANETS_ONLY' : 'ALL';
}

function stringListOf(value: unknown): readonly string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

/** Clamp and merge a partial standing-orders update against `current`. */
export function applyAutoPylotOrders(
  current: AutoPylotStandingOrders,
  change: Partial<AutoPylotStandingOrders>,
  maxEnergy: number = AUTOPYLOT_LIMITS.maxReserveEnergy
): AutoPylotStandingOrders {
  const maxReserve = Math.min(
    AUTOPYLOT_LIMITS.maxReserveEnergy,
    Math.max(0, Math.floor(maxEnergy))
  );
  return {
    minEnergyReserve: clampWhole(
      change.minEnergyReserve ?? current.minEnergyReserve,
      0,
      maxReserve
    ),
    maxHops: clampWhole(change.maxHops ?? current.maxHops, 1, AUTOPYLOT_LIMITS.maxHops),
    scanSystems: change.scanSystems ?? current.scanSystems,
    scanBodies: change.scanBodies ?? current.scanBodies,
    bodyFilter: change.bodyFilter ?? current.bodyFilter,
    stopOnSafeBody: change.stopOnSafeBody ?? current.stopOnSafeBody,
    stopOnUnsafeBody: change.stopOnUnsafeBody ?? current.stopOnUnsafeBody,
    allowMinigameD100: change.allowMinigameD100 ?? current.allowMinigameD100,
  };
}

/** Read standing orders from `memory["orders"]`, filling missing fields with defaults. */
export function readOrdersFromMemory(
  memory: PyBotJsonObject,
  maxEnergy: number = AUTOPYLOT_LIMITS.maxReserveEnergy
): AutoPylotStandingOrders {
  const raw = memory.orders;
  if (!isRecord(raw)) return applyAutoPylotOrders(DEFAULT_AUTOPYLOT_ORDERS, {}, maxEnergy);
  return applyAutoPylotOrders(
    DEFAULT_AUTOPYLOT_ORDERS,
    {
      minEnergyReserve: numberOr(raw.min_energy_reserve, DEFAULT_AUTOPYLOT_ORDERS.minEnergyReserve),
      maxHops: numberOr(raw.max_hops, DEFAULT_AUTOPYLOT_ORDERS.maxHops),
      scanSystems: boolOr(raw.scan_systems, DEFAULT_AUTOPYLOT_ORDERS.scanSystems),
      scanBodies: boolOr(raw.scan_bodies, DEFAULT_AUTOPYLOT_ORDERS.scanBodies),
      bodyFilter: bodyFilterOrDefault(raw.body_filter),
      stopOnSafeBody: boolOr(raw.stop_on_safe_body, DEFAULT_AUTOPYLOT_ORDERS.stopOnSafeBody),
      stopOnUnsafeBody: boolOr(raw.stop_on_unsafe_body, DEFAULT_AUTOPYLOT_ORDERS.stopOnUnsafeBody),
      allowMinigameD100: boolOr(
        raw.allow_minigame_d100,
        DEFAULT_AUTOPYLOT_ORDERS.allowMinigameD100
      ),
    },
    maxEnergy
  );
}

/** Read charter progress & target from `memory["charter"]`, or default idle survey config. */
export function readCharterFromMemory(memory: PyBotJsonObject): AutoPylotCharterState {
  const raw = memory.charter;
  if (!isRecord(raw)) {
    return {
      objective: 'SURVEY_SYSTEMS',
      targetSystemCount: DEFAULT_TARGET_SYSTEM_COUNT,
      targetSystemId: null,
      systemsSurveyed: 0,
      bodiesScanned: 0,
      hopsTaken: 0,
      visitedSystems: [],
      completed: false,
      statusReason: stringOrNull(memory._status),
    };
  }
  return {
    objective: objectiveOrDefault(raw.objective),
    targetSystemCount: clampWhole(
      numberOr(raw.target_systems, DEFAULT_TARGET_SYSTEM_COUNT),
      1,
      AUTOPYLOT_LIMITS.maxTargetSystems
    ),
    targetSystemId: stringOrNull(raw.target_system_id),
    systemsSurveyed: Math.max(0, Math.floor(numberOr(raw.systems_surveyed, 0))),
    bodiesScanned: Math.max(0, Math.floor(numberOr(raw.bodies_scanned, 0))),
    hopsTaken: Math.max(0, Math.floor(numberOr(raw.hops_taken, 0))),
    visitedSystems: stringListOf(raw.visited_systems),
    completed: raw.completed === true,
    statusReason: stringOrNull(raw.status_reason) ?? stringOrNull(memory._status),
  };
}

/** Serialize standing orders into the plain JSON object stored at `memory["orders"]`. */
export function ordersToMemoryJson(orders: AutoPylotStandingOrders): PyBotJsonObject {
  return {
    min_energy_reserve: orders.minEnergyReserve,
    max_hops: orders.maxHops,
    scan_systems: orders.scanSystems,
    scan_bodies: orders.scanBodies,
    body_filter: orders.bodyFilter,
    stop_on_safe_body: orders.stopOnSafeBody,
    stop_on_unsafe_body: orders.stopOnUnsafeBody,
    allow_minigame_d100: orders.allowMinigameD100,
  };
}

/** Serialize charter state into the plain JSON object stored at `memory["charter"]`. */
export function charterToMemoryJson(charter: AutoPylotCharterState): PyBotJsonObject {
  const entries: Record<string, PyBotJsonValue> = {
    objective: charter.objective,
    target_systems: charter.targetSystemCount,
    target_system_id: charter.targetSystemId,
    systems_surveyed: charter.systemsSurveyed,
    bodies_scanned: charter.bodiesScanned,
    hops_taken: charter.hopsTaken,
    visited_systems: [...charter.visitedSystems],
    completed: charter.completed,
    status_reason: charter.statusReason,
  };
  return entries;
}

/** Build a `PYBOT_PATCH_MEMORY` patch updating `memory["orders"]` while preserving user keys. */
export function buildOrdersMemoryPatch(
  currentMemory: PyBotJsonObject,
  change: Partial<AutoPylotStandingOrders>,
  maxEnergy: number = AUTOPYLOT_LIMITS.maxReserveEnergy
): PyBotJsonObject {
  const nextOrders = applyAutoPylotOrders(
    readOrdersFromMemory(currentMemory, maxEnergy),
    change,
    maxEnergy
  );
  return { orders: ordersToMemoryJson(nextOrders) };
}

/** Build a fresh charter + merged standing orders memory patch for activating a new mission. */
export function buildCharterLaunchMemory(
  currentMemory: PyBotJsonObject,
  launch: AutoPylotCharterLaunch,
  maxEnergy: number = AUTOPYLOT_LIMITS.maxReserveEnergy
): PyBotJsonObject {
  const orders = applyAutoPylotOrders(
    readOrdersFromMemory(currentMemory, maxEnergy),
    launch.orders ?? {},
    maxEnergy
  );
  const targetSystemCount = clampWhole(
    launch.targetSystemCount ?? DEFAULT_TARGET_SYSTEM_COUNT,
    1,
    AUTOPYLOT_LIMITS.maxTargetSystems
  );
  const label = AUTOPYLOT_OBJECTIVE_LABELS[launch.objective];
  const initialReason =
    launch.objective === 'SURVEY_SYSTEMS'
      ? `Starting survey (${targetSystemCount} systems)`
      : `Starting ${label.toLowerCase()}`;
  const charter: AutoPylotCharterState = {
    objective: launch.objective,
    targetSystemCount,
    targetSystemId: launch.targetSystemId ?? null,
    systemsSurveyed: 0,
    bodiesScanned: 0,
    hopsTaken: 0,
    visitedSystems: [],
    completed: false,
    statusReason: initialReason,
  };
  return {
    charter: charterToMemoryJson(charter),
    orders: ordersToMemoryJson(orders),
    _status: initialReason,
    _holding: false,
  };
}

/** Read human-readable script status, holding flag, and charter summary from `memory`. */
export function readScriptStatusFromMemory(memory: PyBotJsonObject): AutoPylotStatusSummary {
  const hasCharter = isRecord(memory.charter);
  const charter = hasCharter ? readCharterFromMemory(memory) : null;
  const statusReason = stringOrNull(memory._status) ?? charter?.statusReason ?? null;
  return {
    statusReason,
    holding: memory._holding === true,
    completed: charter?.completed === true,
    charter,
  };
}
