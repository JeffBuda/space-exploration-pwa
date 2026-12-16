/**
 * Save migration for the AutoBot charter. Saves from before AutoBot have no `autobot` block, and
 * a hand-edited or damaged one must not reach the planner, so every field is checked and repaired
 * to a value the engine can use. The last-step memory is dropped: it only guards one retry.
 */
import {
  AUTOBOT_LIMITS,
  AUTOBOT_MODES,
  AUTOBOT_OBJECTIVES,
  DEFAULT_AUTOBOT_ORDERS,
  DEFAULT_TARGET_SYSTEM_COUNT,
  INITIAL_AUTOBOT_CHARTER,
  applyOrders,
  cleanReason,
} from '@/engine/autobotCharter';
import { GAME_CONSTANTS } from '@/engine/constants';
import type {
  AutoBotBodyFilter,
  AutoBotCharter,
  AutoBotMode,
  AutoBotObjective,
  AutoBotStandingOrders,
} from '@/engine/gameStateMachine.types';

type UnknownRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is UnknownRecord =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const wholeOr = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : fallback;

const boolOr = (value: unknown, fallback: boolean): boolean =>
  typeof value === 'boolean' ? value : fallback;

function oneOf<T extends string>(options: readonly T[], value: unknown, fallback: T): T {
  return options.find((option) => option === value) ?? fallback;
}

const BODY_FILTERS: readonly AutoBotBodyFilter[] = ['ALL', 'PLANETS_ONLY'];

function repairOrders(value: unknown, maxEnergy: number): AutoBotStandingOrders {
  const saved = isRecord(value) ? value : {};
  const defaults = DEFAULT_AUTOBOT_ORDERS;
  return applyOrders(
    defaults,
    {
      minEnergyReserve: wholeOr(saved.minEnergyReserve, defaults.minEnergyReserve),
      scanSystems: boolOr(saved.scanSystems, defaults.scanSystems),
      scanBodies: boolOr(saved.scanBodies, defaults.scanBodies),
      bodyFilter: oneOf(BODY_FILTERS, saved.bodyFilter, defaults.bodyFilter),
      stopOnSafeBody: boolOr(saved.stopOnSafeBody, defaults.stopOnSafeBody),
      stopOnUnsafeBody: boolOr(saved.stopOnUnsafeBody, defaults.stopOnUnsafeBody),
      maxHops: wholeOr(saved.maxHops, defaults.maxHops),
      allowMinigameD100: boolOr(saved.allowMinigameD100, defaults.allowMinigameD100),
    },
    maxEnergy
  );
}

function stringList(value: unknown): readonly string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string')
    : [];
}

/** A running charter needs what its objective needs; one that lost it goes back to idle. */
function coherentMode(
  mode: AutoBotMode,
  objective: AutoBotObjective,
  target: unknown
): AutoBotMode {
  return objective === 'ROUTE_AND_SCAN' && typeof target !== 'string' ? 'IDLE' : mode;
}

function repairCharter(value: unknown, maxEnergy: number): AutoBotCharter {
  if (!isRecord(value)) return INITIAL_AUTOBOT_CHARTER;
  const objective = oneOf<AutoBotObjective>(AUTOBOT_OBJECTIVES, value.objective, 'SURVEY_SYSTEMS');
  const mode = oneOf<AutoBotMode>(AUTOBOT_MODES, value.mode, 'IDLE');
  const reason = typeof value.statusReason === 'string' ? cleanReason(value.statusReason) : '';
  const charter: AutoBotCharter = {
    id: typeof value.id === 'string' && value.id !== '' ? value.id : INITIAL_AUTOBOT_CHARTER.id,
    mode: coherentMode(mode, objective, value.targetSystemId),
    objective,
    targetSystemCount: Math.min(
      AUTOBOT_LIMITS.maxTargetSystems,
      Math.max(1, wholeOr(value.targetSystemCount, DEFAULT_TARGET_SYSTEM_COUNT))
    ),
    systemsSurveyedCount: wholeOr(value.systemsSurveyedCount, 0),
    bodiesScannedCount: wholeOr(value.bodiesScannedCount, 0),
    hopsTakenCount: wholeOr(value.hopsTakenCount, 0),
    visitedCharterSystemIds: stringList(value.visitedCharterSystemIds),
    statusReason: reason === '' ? INITIAL_AUTOBOT_CHARTER.statusReason : reason,
    orders: repairOrders(value.orders, maxEnergy),
  };
  return typeof value.targetSystemId === 'string'
    ? { ...charter, targetSystemId: value.targetSystemId }
    : charter;
}

/** Give a save a valid `autobot` block: absent ones start idle, damaged ones are repaired. */
export function withAutobotDefaults(state: unknown): unknown {
  if (!isRecord(state)) return state;
  const maxEnergy =
    typeof state.maxEnergy === 'number' && Number.isFinite(state.maxEnergy)
      ? state.maxEnergy
      : GAME_CONSTANTS.MAX_ENERGY;
  return { ...state, autobot: repairCharter(state.autobot, maxEnergy) };
}
