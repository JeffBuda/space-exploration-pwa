/**
 * IndexedDB persistence for the Space Exploration PWA.
 *
 * Database: `space_idle_db`, object store: `gameState`, key: `current_run`.
 * Persists `GameState` plus the `lastTimestampMs` wall-clock timestamp so the
 * offline delta engine can resolve elapsed time on wake. Never touches
 * `localStorage` or the browser cache — clearing Service Worker caches therefore
 * never deletes `space_idle_db`.
 *
 * All IndexedDB access is confined to this module; everything else is pure JSON
 * serialization so the pure layers stay framework-free.
 */
import type { GameState, GamePhase, MilestoneCounters } from '@/engine/gameStateMachine.types';
import { isValidProbeStateSlice } from '@/engine/probeMigrations';
import { MINIGAME_KINDS } from '@/game/minigameKinds';
import {
  isValidDebugState,
  isValidMinigamesState,
  isValidFinancialState,
} from '@/lib/saveMigrations';
import { migrateSave } from '@/lib/saveMigrationChain';
import { isValidLoanState } from '@/lib/saveLoanState';
import { isRecord } from '@/lib/records';
import { isValidColonyState } from '@/lib/saveColonyState';

const DB_NAME = 'space_idle_db';
const STORE_NAME = 'gameState';
const KEY = 'current_run';
const VERSION = 1;

/** Exhaustive on purpose: adding a `GamePhase` fails typecheck until it is listed here. */
const PHASE_SET: Readonly<Record<GamePhase, true>> = {
  INSTALL_GATE: true,
  STAR_SYSTEM_HUB: true,
  SPACEPORT_WELCOME: true,
  SPACEPORT_MARKET: true,
  SPACEPORT_JOB_BOARD: true,
  SPACEPORT_BANK: true,
  IN_TRANSIT: true,
  PIRATE_LOSS: true,
  ORBITING_BODY: true,
  MINIGAME: true,
  LANDED_MINING: true,
  END_GAME: true,
};
const VALID_PHASES: ReadonlySet<string> = new Set(Object.keys(PHASE_SET));

export interface PersistedRun {
  state: GameState;
  lastTimestampMs: number;
}

// ── IndexedDB access ──────────────────────────────────────────────────────────

function isIndexedDBAvailable(): boolean {
  return typeof indexedDB !== 'undefined' && !!indexedDB;
}

function openDatabase(): Promise<IDBDatabase | null> {
  if (!isIndexedDBAvailable()) return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
    request.onblocked = () => resolve(null);
  });
}

/** Persist `{ state, lastTimestampMs }` under key `current_run`. */
export function persistRun(
  state: GameState,
  lastTimestampMs: number = Date.now()
): Promise<boolean> {
  return openDatabase().then((db) => {
    if (!db) return false;
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const request = store.put({ state, lastTimestampMs }, KEY);
      request.onsuccess = () => resolve(true);
      request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
      tx.oncomplete = () => db.close();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    });
  });
}

/** Load the last persisted run, or null when none exists / IDB is unavailable. */
export function loadSavedRun(): Promise<PersistedRun | null> {
  return openDatabase().then((db) => {
    if (!db) return null;
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const request = store.get(KEY);
      request.onsuccess = () => resolve(toValidPersistedRun(request.result));
      request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
      tx.oncomplete = () => db.close();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    });
  });
}

/**
 * Accept a stored run only when it still matches the current save shape. Legacy
 * saves (e.g. missing `scannedSystemIds` or universe fields) resolve to null so
 * the app boots a fresh seeded run instead of crashing on undefined fields.
 */
function toValidPersistedRun(value: unknown): PersistedRun | null {
  if (!isRecord(value)) return null;
  const state = migrateSave(value.state);
  return isValidGameState(state) && isValidTimestamp(value.lastTimestampMs)
    ? { state, lastTimestampMs: value.lastTimestampMs }
    : null;
}

// ── Save export / import (JSON) ───────────────────────────────────────────────

/**
 * Serialize a run to JSON for Export Save (download or clipboard copy).
 * The shell owns the download/copy mechanism; this is pure serialization.
 */
export function exportSave(state: GameState, lastTimestampMs: number = Date.now()): string {
  return JSON.stringify(
    {
      schema: 'space_idle_save_v1',
      state,
      lastTimestampMs,
      exportedAt: Date.now(),
    },
    null,
    2
  );
}

/**
 * Validate and restore an Import Save payload. Returns null for any malformed
 * or tampered payload — the caller decides how to surface the error.
 */
export function importSave(json: string): PersistedRun | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || parsed.schema !== 'space_idle_save_v1') return null;
  const state = migrateSave(parsed.state);
  return isValidGameState(state) && isValidTimestamp(parsed.lastTimestampMs)
    ? { state, lastTimestampMs: parsed.lastTimestampMs }
    : null;
}

function isValidUniverseState(state: Readonly<Record<string, unknown>>): boolean {
  return (
    isString(state.originalSeed) &&
    isPlainRecord(state.universeNodes) &&
    Array.isArray(state.universeEdges) &&
    state.universeEdges.every((edge) => isRecord(edge) && isBoolean(edge.hasPirates)) &&
    isPlainRecord(state.universeBodies) &&
    isPlainRecord(state.portMarkets) &&
    isStringArray(state.revealedNodeIds) &&
    isStringArray(state.scannedSystemIds)
  );
}

function isValidRunState(state: Readonly<Record<string, unknown>>): boolean {
  return (
    isFiniteNumber(state.credits) &&
    isValidFinancialState(state) &&
    isValidEnergyPair(state.currentEnergy, state.maxEnergy) &&
    isCargoRecord(state.cargo) &&
    isValidIdArray(state.discoveredElementIds) &&
    isStringArray(state.scannedBodyIds) &&
    isStringArray(state.activeRoute) &&
    isRouteSlotsRecord(state.routeSlots) &&
    isBoolean(state.endlessMode) &&
    isBoolean(state.ambushTriggeredThisLeg) &&
    isValidCredits(state.miningProgressSeconds) &&
    isBoolean(state.systemMenuOpen) &&
    isBoolean(state.debugConsoleOpen) &&
    isValidContractState(state) &&
    isValidLoansAndColonies(state) &&
    isValidProbeState(state) &&
    isString(state.currentLocationId) &&
    isString(state.lastSpaceportSystemId) &&
    (state.activeHop === null || isActiveHop(state.activeHop))
  );
}

function isValidLoansAndColonies(state: Readonly<Record<string, unknown>>): boolean {
  return isValidLoanState(state) && isValidColonyState(state);
}

function isValidContractState(state: Readonly<Record<string, unknown>>): boolean {
  return (
    Array.isArray(state.activeContracts) &&
    state.activeContracts.every(isActiveContractShape) &&
    Array.isArray(state.recentExpiredContracts) &&
    isValidCredits(state.elapsedSeconds)
  );
}

function isValidProbeState(state: Readonly<Record<string, unknown>>): boolean {
  return isValidProbeStateSlice(state);
}

function isActiveContractShape(value: unknown): boolean {
  return (
    isRecord(value) &&
    isString(value.id) &&
    isString(value.destinationSystemId) &&
    (value.remainingSeconds === null || typeof value.remainingSeconds === 'number') &&
    (value.timeLimitSeconds === null || typeof value.timeLimitSeconds === 'number') &&
    isString(value.deadlineBucket) &&
    typeof value.bidCredits === 'number' &&
    typeof value.depositCredits === 'number'
  );
}

function isValidGameState(value: unknown): value is GameState {
  if (!isRecord(value)) return false;
  if (typeof value.gamePhase !== 'string' || !VALID_PHASES.has(value.gamePhase)) return false;
  return (
    isValidUniverseState(value) &&
    isValidRunState(value) &&
    isValidMilestoneState(value) &&
    isValidMinigamesState(value.minigames, MINIGAME_KINDS) &&
    isValidDebugState(value.debug, MINIGAME_KINDS) &&
    isValidTutorialState(value.tutorial)
  );
}

/** Milestone fields are optional so pre-US-018 saves still load; hydration defaults them. */
function isValidMilestoneState(state: Readonly<Record<string, unknown>>): boolean {
  const milestonesValid =
    state.milestones === undefined || isValidMilestoneCounters(state.milestones);
  const unlockedValid =
    state.unlockedAchievementIds === undefined ||
    (Array.isArray(state.unlockedAchievementIds) &&
      state.unlockedAchievementIds.every((id) => typeof id === 'string'));
  return milestonesValid && unlockedValid;
}

function isValidMilestoneCounters(value: unknown): value is MilestoneCounters {
  if (!isRecord(value)) return false;
  return (
    typeof value.totalWarpSeconds === 'number' &&
    typeof value.piratesEvadedCount === 'number' &&
    typeof value.tradesCompletedCount === 'number' &&
    typeof value.safeLandingsCount === 'number' &&
    typeof value.frontierEdgesChartedCount === 'number' &&
    typeof value.multiHopCompleted === 'boolean' &&
    typeof value.minedExoticOrRare === 'boolean' &&
    typeof value.visitedNonSolSystem === 'boolean'
  );
}

function isValidTimestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isValidCredits(value: unknown): boolean {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isFiniteNumber(value: unknown): boolean {
  return typeof value === 'number' && Number.isFinite(value);
}

function isValidEnergyPair(current: unknown, max: unknown): boolean {
  return (
    typeof current === 'number' &&
    Number.isFinite(current) &&
    typeof max === 'number' &&
    Number.isFinite(max) &&
    current >= 0 &&
    current <= max
  );
}

function isValidIdArray(value: unknown): value is readonly number[] {
  return Array.isArray(value) && value.every(Number.isFinite);
}

function isStringArray(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every((id): id is string => typeof id === 'string');
}

function isBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean';
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.getPrototypeOf(value) === Object.prototype
  );
}

function isCargoRecord(value: unknown): value is Record<string, number> {
  if (!isPlainRecord(value)) return false;
  return Object.values(value).every(
    (qty) => typeof qty === 'number' && Number.isFinite(qty) && qty >= 0
  );
}

function isRouteSlotsRecord(value: unknown): value is Record<string, readonly string[]> {
  if (!isPlainRecord(value)) return false;
  return Object.values(value).every(
    (route) => Array.isArray(route) && route.every((id) => typeof id === 'string')
  );
}

function isActiveHop(
  value: unknown
): value is { fromNodeId: string; toNodeId: string; remainingSeconds: number; energyCost: number } {
  return (
    isRecord(value) &&
    typeof value.fromNodeId === 'string' &&
    typeof value.toNodeId === 'string' &&
    typeof value.remainingSeconds === 'number' &&
    typeof value.energyCost === 'number'
  );
}

/** Tutorial state is always backfilled by `withTutorialDefaults`, so a missing or malformed block
 *  is repaired rather than rejecting the save. */
export function isValidTutorialState(value: unknown): boolean {
  if (!isPlainRecord(value)) return false;
  return typeof value.enabled === 'boolean' && isStringArray(value.dismissedScreenIds);
}
