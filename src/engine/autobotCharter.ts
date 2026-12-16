/**
 * AutoBot charter defaults and the pure rules that read or reshape a charter.
 * The planner (`autobotEngine`), the reducer handlers and the save migration all start here,
 * so the defaults and the limits live in one place. Pure: no clock, randomness or I/O.
 */
import type {
  AutoBotCharter,
  AutoBotLaunch,
  AutoBotMode,
  AutoBotObjective,
  AutoBotStandingOrders,
  GameAction,
} from './gameStateMachine.types';

/** The actions that belong to AutoBot itself; the Log gives these the ship's energy and credits. */
export const AUTOBOT_ACTION_TYPES: ReadonlySet<GameAction['type']> = new Set([
  'START_AUTOBOT_CHARTER',
  'UPDATE_AUTOBOT_ORDERS',
  'SET_AUTOBOT_MODE',
  'RECORD_AUTOBOT_STEP',
]);

export const DEFAULT_AUTOBOT_ORDERS: AutoBotStandingOrders = {
  minEnergyReserve: 20,
  scanSystems: true,
  scanBodies: true,
  bodyFilter: 'ALL',
  stopOnSafeBody: false,
  stopOnUnsafeBody: false,
  maxHops: 10,
  allowMinigameD100: false,
};

export const DEFAULT_TARGET_SYSTEM_COUNT = 3;

/** The mode change, and the reason the Log shows, for each control the player has: chat and the map pill. */
export const AUTOBOT_PLAYER_CONTROLS = {
  pause: { mode: 'PAUSED', reason: 'Paused by player' },
  hold: { mode: 'HOLDING', reason: 'Held by player' },
  resume: { mode: 'ACTIVE', reason: 'Resumed by player' },
  stop: { mode: 'IDLE', reason: 'Stopped by player' },
} as const satisfies Record<string, { readonly mode: AutoBotMode; readonly reason: string }>;

export type AutoBotPlayerControl = keyof typeof AUTOBOT_PLAYER_CONTROLS;

/** Bounds every order is clamped to, so a typo or a crafted save cannot make a charter unbounded. */
export const AUTOBOT_LIMITS = {
  maxTargetSystems: 50,
  maxHops: 99,
  maxReserveEnergy: 100,
} as const;

export const INITIAL_AUTOBOT_CHARTER: AutoBotCharter = {
  id: 'autobot-0',
  mode: 'IDLE',
  objective: 'SURVEY_SYSTEMS',
  targetSystemCount: DEFAULT_TARGET_SYSTEM_COUNT,
  systemsSurveyedCount: 0,
  bodiesScannedCount: 0,
  hopsTakenCount: 0,
  visitedCharterSystemIds: [],
  statusReason: 'AutoBot is idle',
  orders: DEFAULT_AUTOBOT_ORDERS,
};

export const AUTOBOT_MODES: readonly AutoBotMode[] = [
  'IDLE',
  'ACTIVE',
  'HOLDING',
  'PAUSED',
  'COMPLETED',
];

export const AUTOBOT_OBJECTIVES: readonly AutoBotObjective[] = [
  'SURVEY_SYSTEMS',
  'SCAN_CURRENT_SYSTEM',
  'SCAN_LOCAL_BODIES',
  'ROUTE_AND_SCAN',
];

export const AUTOBOT_OBJECTIVE_LABELS: Readonly<Record<AutoBotObjective, string>> = {
  SURVEY_SYSTEMS: 'Survey systems',
  SCAN_CURRENT_SYSTEM: 'Scan current system',
  SCAN_LOCAL_BODIES: 'Scan local bodies',
  ROUTE_AND_SCAN: 'Route and scan',
};

const REASON_MAX_LENGTH = 160;

function clampWhole(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.floor(value)));
}

/** A reason is one short line: trimmed and capped so a long text never bloats the save or the Log. */
export function cleanReason(reason: string): string {
  return reason.replace(/\s+/g, ' ').trim().slice(0, REASON_MAX_LENGTH);
}

/** `orders` with every changed field applied and clamped; the same object when nothing changes. */
export function applyOrders(
  current: AutoBotStandingOrders,
  change: Partial<AutoBotStandingOrders>,
  maxEnergy: number
): AutoBotStandingOrders {
  const next: AutoBotStandingOrders = {
    minEnergyReserve: clampWhole(
      change.minEnergyReserve ?? current.minEnergyReserve,
      0,
      Math.min(AUTOBOT_LIMITS.maxReserveEnergy, maxEnergy)
    ),
    scanSystems: change.scanSystems ?? current.scanSystems,
    scanBodies: change.scanBodies ?? current.scanBodies,
    bodyFilter: change.bodyFilter ?? current.bodyFilter,
    stopOnSafeBody: change.stopOnSafeBody ?? current.stopOnSafeBody,
    stopOnUnsafeBody: change.stopOnUnsafeBody ?? current.stopOnUnsafeBody,
    maxHops: clampWhole(change.maxHops ?? current.maxHops, 1, AUTOBOT_LIMITS.maxHops),
    allowMinigameD100: change.allowMinigameD100 ?? current.allowMinigameD100,
  };
  return sameOrders(current, next) ? current : next;
}

function sameOrders(a: AutoBotStandingOrders, b: AutoBotStandingOrders): boolean {
  return (
    a.minEnergyReserve === b.minEnergyReserve &&
    a.scanSystems === b.scanSystems &&
    a.scanBodies === b.scanBodies &&
    a.bodyFilter === b.bodyFilter &&
    a.stopOnSafeBody === b.stopOnSafeBody &&
    a.stopOnUnsafeBody === b.stopOnUnsafeBody &&
    a.maxHops === b.maxHops &&
    a.allowMinigameD100 === b.allowMinigameD100
  );
}

/** `autobot-3` → `autobot-4`; an unreadable id restarts the count, so ids stay unique per run. */
export function nextCharterId(previousId: string): string {
  const match = /^autobot-(\d+)$/.exec(previousId);
  const previous = match?.[1] === undefined ? 0 : Number(match[1]);
  return `autobot-${String(previous + 1)}`;
}

/** The fresh charter a launch starts: counters at zero, the standing orders with the launch's overrides. */
export function buildCharter(
  previous: AutoBotCharter,
  launch: AutoBotLaunch,
  maxEnergy: number,
  statusReason: string
): AutoBotCharter {
  const base: AutoBotCharter = {
    ...INITIAL_AUTOBOT_CHARTER,
    id: nextCharterId(previous.id),
    mode: 'ACTIVE',
    objective: launch.objective,
    targetSystemCount: clampWhole(
      launch.targetSystemCount ?? DEFAULT_TARGET_SYSTEM_COUNT,
      1,
      AUTOBOT_LIMITS.maxTargetSystems
    ),
    statusReason: cleanReason(statusReason),
    orders: applyOrders(previous.orders, launch.orders ?? {}, maxEnergy),
  };
  return launch.objective === 'ROUTE_AND_SCAN' && launch.targetSystemId !== undefined
    ? { ...base, targetSystemId: launch.targetSystemId }
    : base;
}

/** A new run starts with no charter; the standing orders are the player's preferences and stay. */
export function resetAutoBotForNewRun(charter: AutoBotCharter): AutoBotCharter {
  return { ...INITIAL_AUTOBOT_CHARTER, orders: charter.orders };
}

/** The charter without what it remembers about its last steps; a resume starts from a clean slate. */
export function clearRunMemory(charter: AutoBotCharter): AutoBotCharter {
  const { lastEmittedActionType, stopAcknowledgedBodyId, ...kept } = charter;
  return kept;
}

/** True while a charter is on the books and the player may still resume or stop it. */
export function isCharterOpen(charter: AutoBotCharter): boolean {
  return charter.mode === 'ACTIVE' || charter.mode === 'HOLDING' || charter.mode === 'PAUSED';
}
