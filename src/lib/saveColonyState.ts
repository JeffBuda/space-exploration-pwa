/**
 * Save shape for mining colonies: the migration that backfills `colonies` and
 * `colonyEstablishments` on older saves (turning the retired single `colonyEstablishment` into a
 * list), and the check that a loaded save carries them in a usable form. Pure, like the other
 * save modules.
 */
import type { GameState } from '@/engine/gameStateMachine.types';
import { isFiniteNumber, isRecord, type UnknownRecord } from './saveGuards';

const MIN_PROFIT_SHARE_PCT = 1;
const MAX_PROFIT_SHARE_PCT = 25;

function isSavedColony(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.bodyId === 'string' &&
    isFiniteNumber(value.profitSharePct) &&
    value.profitSharePct >= MIN_PROFIT_SHARE_PCT &&
    value.profitSharePct <= MAX_PROFIT_SHARE_PCT &&
    isFiniteNumber(value.establishedAtElapsedSeconds) &&
    isFiniteNumber(value.totalProfitCr) &&
    value.totalProfitCr >= 0
  );
}

/** Saves from before colony profit totals were tracked start every colony at 0 CR paid out. */
function withProfitTotal(value: unknown): unknown {
  return isRecord(value) && value.totalProfitCr === undefined
    ? { ...value, totalProfitCr: 0 }
    : value;
}

function isSavedEstablishment(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.bodyId === 'string' &&
    isFiniteNumber(value.progressSeconds) &&
    value.progressSeconds >= 0 &&
    isFiniteNumber(value.establishedAtElapsedSeconds)
  );
}

/**
 * Every build in a save: the `colonyEstablishments` list, or the one build a save from before
 * builds could run side by side kept in `colonyEstablishment`.
 */
function savedBuilds(state: UnknownRecord): readonly unknown[] {
  if (Array.isArray(state.colonyEstablishments)) return state.colonyEstablishments;
  return state.colonyEstablishment === undefined ? [] : [state.colonyEstablishment];
}

/** Colony fields for a save: unusable colonies and unusable builds are dropped. */
export function repairColonyFields(state: UnknownRecord): {
  readonly colonies: readonly unknown[];
  readonly colonyEstablishments: readonly unknown[];
} {
  const colonies = Array.isArray(state.colonies) ? state.colonies.map(withProfitTotal) : [];
  return {
    colonies: colonies.filter(isSavedColony),
    colonyEstablishments: savedBuilds(state).filter(isSavedEstablishment),
  };
}

/** A loaded save's colony fields are present and well formed (the migration has already run). */
export function isValidColonyState(state: Partial<GameState>): boolean {
  return (
    Array.isArray(state.colonies) &&
    state.colonies.every(isSavedColony) &&
    Array.isArray(state.colonyEstablishments) &&
    state.colonyEstablishments.every(isSavedEstablishment)
  );
}
