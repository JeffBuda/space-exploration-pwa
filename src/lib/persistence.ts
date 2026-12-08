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
import { INITIAL_MINIGAMES } from '@/engine/gameStateMachine.minigames';
import { deadlineBucketForSeconds } from '@/engine/contractEngine';
import { omitKey } from '@/lib/records';

const DB_NAME = 'space_idle_db';
const STORE_NAME = 'gameState';
const KEY = 'current_run';
const VERSION = 1;

const VALID_PHASES: readonly GamePhase[] = [
  'INSTALL_GATE',
  'STAR_SYSTEM_HUB',
  'SPACEPORT_WELCOME',
  'SPACEPORT_MARKET',
  'SPACEPORT_JOB_BOARD',
  'IN_TRANSIT',
  'PIRATE_ENCOUNTER',
  'PIRATE_LOSS',
  'ORBITING_BODY',
  'LANDING_APPROACH',
  'UNSAFE_RECOVERY',
  'LANDED_MINING',
  'CODEX_VICTORY',
];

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
  const run = value as { state?: unknown; lastTimestampMs?: unknown } | null | undefined;
  if (run === null || run === undefined || typeof run !== 'object') return null;
  const state = withPirateDefaults(withProbeDefaults(withContractDefaults(run.state)));
  return isValidGameState(state) && isValidTimestamp(run.lastTimestampMs)
    ? ({ ...run, state } as PersistedRun)
    : null;
}

/**
 * Contracts accepted before deadline buckets existed carry `riskTier` instead of
 * `deadlineBucket`: derive the bucket from the time limit and drop the old field.
 */
function migrateActiveContracts(value: unknown): unknown {
  if (!Array.isArray(value)) return value ?? [];
  return value.map((entry: unknown) => {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) return entry;
    const contract: Record<string, unknown> = { ...(entry as Record<string, unknown>) };
    delete contract.riskTier;
    if (typeof contract.deadlineBucket === 'string') return contract;
    const limit = typeof contract.timeLimitSeconds === 'number' ? contract.timeLimitSeconds : null;
    return { ...contract, deadlineBucket: deadlineBucketForSeconds(limit) };
  });
}

/**
 * Save migration: runs saved before the Job Board shipped have no contract fields.
 * Default them so those saves keep loading instead of resetting to a fresh run.
 */
function withContractDefaults(state: unknown): unknown {
  if (state === null || typeof state !== 'object' || Array.isArray(state)) return state;
  const legacy = state as Record<string, unknown>;
  return {
    ...legacy,
    activeContracts: migrateActiveContracts(legacy.activeContracts),
    recentExpiredContracts: legacy.recentExpiredContracts ?? [],
    elapsedSeconds: legacy.elapsedSeconds ?? 0,
  };
}

/**
 * Save migration: runs saved before unmanned probes shipped have no probe fields.
 * Default them so those saves keep loading instead of resetting to a fresh run.
 */
function withProbeDefaults(state: unknown): unknown {
  if (state === null || typeof state !== 'object' || Array.isArray(state)) return state;
  const legacy = state as Record<string, unknown>;
  return {
    ...legacy,
    probes: legacy.probes ?? { recon: 0, survey: 0 },
    activeProbes: legacy.activeProbes ?? [],
    latestRetiredProbeNotice: legacy.latestRetiredProbeNotice ?? null,
    probeChartedEdgeIds: legacy.probeChartedEdgeIds ?? [],
  };
}

/**
 * Save migration: ambushes were a countdown, an evasion meter, then a live round under
 * `pirates`; they are now a replay-verified minigame under `minigames`. A save frozen
 * mid-ambush gets a fresh run on its next tick.
 */
function withPirateDefaults(state: unknown): unknown {
  if (state === null || typeof state !== 'object' || Array.isArray(state)) return state;
  const record = state as Record<string, unknown>;
  const retired = ['ambushRemainingSeconds', 'evasionProgress', 'pirates'];
  const current = retired.reduce((acc, key) => omitKey(acc, key), record);
  return { ...current, minigames: current.minigames ?? INITIAL_MINIGAMES };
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
  if (parsed === null || typeof parsed !== 'object') return null;
  const migrated = {
    ...parsed,
    state: withPirateDefaults(
      withProbeDefaults(withContractDefaults((parsed as { state?: unknown }).state))
    ),
  };
  return isValidSavePayload(migrated) ? migrated : null;
}

/** Type guard: `value` is a fully valid persisted run payload. */
function isValidSavePayload(value: unknown): value is PersistedRun {
  const run = value as { schema?: unknown; state?: unknown; lastTimestampMs?: unknown } | null;
  if (run === null || typeof run !== 'object') return false;
  if (run.schema !== 'space_idle_save_v1') return false;
  return isValidGameState(run.state) && isValidTimestamp(run.lastTimestampMs);
}

function isValidUniverseState(state: Partial<GameState>): boolean {
  return (
    isString(state.originalSeed) &&
    isPlainRecord(state.universeNodes) &&
    Array.isArray(state.universeEdges) &&
    state.universeEdges.every((edge: unknown) =>
      isBoolean((edge as { hasPirates?: unknown } | null)?.hasPirates)
    ) &&
    isPlainRecord(state.universeBodies) &&
    isStringArray(state.revealedNodeIds) &&
    isStringArray(state.scannedSystemIds)
  );
}

function isValidRunState(state: Partial<GameState>): boolean {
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
    isValidCredits(state.miningProgressSeconds) &&
    isBoolean(state.systemMenuOpen) &&
    isBoolean(state.debugConsoleOpen) &&
    isValidContractState(state) &&
    isValidProbeState(state) &&
    isString(state.currentLocationId) &&
    isString(state.lastSpaceportSystemId) &&
    (state.activeHop === null || isActiveHop(state.activeHop))
  );
}

function isValidContractState(state: Partial<GameState>): boolean {
  return (
    Array.isArray(state.activeContracts) &&
    state.activeContracts.every(isActiveContractShape) &&
    Array.isArray(state.recentExpiredContracts) &&
    isValidCredits(state.elapsedSeconds)
  );
}

function isValidProbeState(state: Partial<GameState>): boolean {
  const { probes } = state;
  return (
    isPlainRecord(probes) &&
    isWholeCount(probes.recon) &&
    isWholeCount(probes.survey) &&
    isStringArray(state.probeChartedEdgeIds) &&
    Array.isArray(state.activeProbes) &&
    state.activeProbes.every(isActiveProbeShape) &&
    (state.latestRetiredProbeNotice === null ||
      isRetiredNoticeShape(state.latestRetiredProbeNotice))
  );
}

function isWholeCount(value: unknown): boolean {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isActiveProbeShape(value: unknown): boolean {
  const probe = value as Record<string, unknown> | null;
  return (
    probe !== null &&
    typeof probe === 'object' &&
    isString(probe.id) &&
    (probe.tierId === 'recon' || probe.tierId === 'survey') &&
    isString(probe.direction) &&
    isString(probe.currentNodeId) &&
    isString(probe.legToNodeId) &&
    isString(probe.legEdgeId) &&
    typeof probe.legRemainingSeconds === 'number' &&
    typeof probe.legDistanceLY === 'number' &&
    typeof probe.remainingRangeLY === 'number' &&
    isStringArray(probe.visitedNodeIds) &&
    isWholeCount(probe.discoveredCount)
  );
}

function isRetiredNoticeShape(value: unknown): boolean {
  const notice = value as Record<string, unknown> | null;
  return (
    notice !== null &&
    typeof notice === 'object' &&
    isString(notice.id) &&
    (notice.tierId === 'recon' || notice.tierId === 'survey') &&
    isString(notice.direction) &&
    isWholeCount(notice.systemsRevealedCount) &&
    isString(notice.lastSystemName)
  );
}

function isActiveContractShape(value: unknown): boolean {
  const contract = value as Record<string, unknown> | null;
  return (
    contract !== null &&
    typeof contract === 'object' &&
    isString(contract.id) &&
    isString(contract.destinationSystemId) &&
    (contract.remainingSeconds === null || typeof contract.remainingSeconds === 'number') &&
    (contract.timeLimitSeconds === null || typeof contract.timeLimitSeconds === 'number') &&
    isString(contract.deadlineBucket) &&
    typeof contract.bidCredits === 'number' &&
    typeof contract.depositCredits === 'number'
  );
}

function isValidGameState(value: unknown): value is GameState {
  if (value === null || typeof value !== 'object') return false;
  const state = value as Partial<GameState>;
  if (!VALID_PHASES.includes(state.gamePhase as GamePhase)) return false;
  return isValidUniverseState(state) && isValidRunState(state) && isValidMilestoneState(state);
}

/** Milestone fields are optional so pre-US-018 saves still load; hydration defaults them. */
function isValidMilestoneState(state: Partial<GameState>): boolean {
  const milestonesValid =
    state.milestones === undefined || isValidMilestoneCounters(state.milestones);
  const unlockedValid =
    state.unlockedAchievementIds === undefined ||
    (Array.isArray(state.unlockedAchievementIds) &&
      state.unlockedAchievementIds.every((id) => typeof id === 'string'));
  return milestonesValid && unlockedValid;
}

function isValidMilestoneCounters(value: unknown): value is MilestoneCounters {
  if (value === null || typeof value !== 'object') return false;
  const m = value as Partial<MilestoneCounters>;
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
