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

const DB_NAME = 'space_idle_db';
const STORE_NAME = 'gameState';
const KEY = 'current_run';
const VERSION = 1;

const VALID_PHASES: readonly GamePhase[] = [
  'INSTALL_GATE',
  'STAR_SYSTEM_HUB',
  'SPACEPORT_WELCOME',
  'SPACEPORT_MARKET',
  'IN_TRANSIT',
  'PIRATE_ENCOUNTER',
  'PIRATE_LOSS',
  'ORBITING_BODY',
  'LANDING_APPROACH',
  'UNSAFE_RECOVERY',
  'LANDED_MINING',
  'CODEX_VICTORY',
];

interface SavedRun {
  state: GameState;
  lastTimestampMs: number;
}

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
    request.onerror = () => reject(request.error);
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
      const request = store.put({ state, lastTimestampMs } as SavedRun, KEY);
      request.onsuccess = () => resolve(true);
      request.onerror = () => reject(request.error);
      tx.oncomplete = () => db.close();
      tx.onerror = () => reject(tx.error);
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
      request.onsuccess = () => resolve((request.result as PersistedRun | undefined) ?? null);
      request.onerror = () => reject(request.error);
      tx.oncomplete = () => db.close();
      tx.onerror = () => reject(tx.error);
    });
  });
}

/** Drop the persisted run (used by New Run / Reset). */
export function clearSavedRun(): Promise<void> {
  return openDatabase().then((db) => {
    if (!db) return;
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const request = store.delete(KEY);
      request.onsuccess = () => resolve();
      tx.oncomplete = () => db.close();
    });
  });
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
  return isValidSavePayload(parsed) ? (parsed as PersistedRun) : null;
}

/** Type guard: `value` is a fully valid persisted run payload. */
function isValidSavePayload(value: unknown): value is PersistedRun {
  const run = value as { schema?: unknown; state?: unknown; lastTimestampMs?: unknown } | null;
  if (run === null || typeof run !== 'object') return false;
  if (run.schema !== 'space_idle_save_v1') return false;
  return isValidGameState(run.state) && isValidTimestamp(run.lastTimestampMs);
}

function isValidMilestoneCounters(value: unknown): value is MilestoneCounters {
  const m = value as Partial<MilestoneCounters> | undefined;
  if (m === null || typeof m !== 'object') return false;
  return (
    typeof m.totalWarpSeconds === 'number' &&
    typeof m.piratesEvadedCount === 'number' &&
    typeof m.tradesCompletedCount === 'number' &&
    typeof m.safeLandingsCount === 'number' &&
    typeof m.frontierEdgesChartedCount === 'number' &&
    typeof m.multiHopCompleted === 'boolean' &&
    typeof m.minedExoticOrRare === 'boolean' &&
    typeof m.visitedNonSolSystem === 'boolean'
  );
}

function isValidBaseGameState(state: Partial<GameState>): boolean {
  return (
    isValidCredits(state.credits) &&
    isValidEnergyPair(state.currentEnergy, state.maxEnergy) &&
    isCargoRecord(state.cargo) &&
    isValidIdArray(state.discoveredElementIds) &&
    isStringArray(state.scannedBodyIds) &&
    isStringArray(state.activeRoute) &&
    isRouteSlotsRecord(state.routeSlots) &&
    isBoolean(state.endlessMode) &&
    isBoolean(state.ambushTriggeredThisLeg) &&
    isBoolean(state.systemMenuOpen) &&
    isBoolean(state.debugConsoleOpen) &&
    isString(state.currentLocationId) &&
    isString(state.lastSpaceportSystemId) &&
    (state.activeHop === null || isActiveHop(state.activeHop))
  );
}

function isValidGameState(value: unknown): value is GameState {
  const state = value as Partial<GameState> | undefined;
  if (state === null || typeof state !== 'object') return false;
  if (!VALID_PHASES.includes(state.gamePhase as GamePhase)) return false;

  // Validate new milestone fields with backward compatibility (optional, default to initial values).
  const milestonesValid =
    state.milestones === undefined || isValidMilestoneCounters(state.milestones);

  const unlockedValid =
    state.unlockedAchievementIds === undefined ||
    (Array.isArray(state.unlockedAchievementIds) &&
      state.unlockedAchievementIds.every((id) => typeof id === 'string'));

  return isValidBaseGameState(state) && milestonesValid && unlockedValid;
}

function isValidTimestamp(value: unknown): boolean {
  return typeof value === 'number' && Number.isFinite(value);
}

function isValidCredits(value: unknown): boolean {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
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
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    typeof (value as Record<string, unknown>).fromNodeId === 'string' &&
    typeof (value as Record<string, unknown>).toNodeId === 'string' &&
    typeof (value as Record<string, unknown>).remainingSeconds === 'number' &&
    typeof (value as Record<string, unknown>).energyCost === 'number'
  );
}
