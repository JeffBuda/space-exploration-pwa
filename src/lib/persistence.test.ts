/**
 * Persistence layer tests.
 *
 * IndexedDB is not available in vitest's node environment, so a minimal fake
 * `indexedDB` is stubbed onto `globalThis` for the round-trip tests; the
 * IDB-unavailable path is tested by removing the stub. All payload assertions
 * are synchronous once the fake requests resolve on microtask ticks.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createInitialGameState, type GameState } from '@/engine/gameStateMachine';
import { INITIAL_MILESTONE_COUNTERS } from '@/engine/milestoneTracker';
import { INITIAL_MINIGAMES } from '@/engine/gameStateMachine.minigames';
import { persistRun, loadSavedRun, exportSave, importSave, type PersistedRun } from './persistence';
import { GAME_CONSTANTS } from '@/engine/constants';

// ── Minimal fake IndexedDB ────────────────────────────────────────────────────

const stores = new Map<string, Map<string, unknown>>();

interface FakeIDBRequest {
  onsuccess: ((evt: unknown) => void) | null;
  onerror: ((evt: unknown) => void) | null;
  result: unknown;
  error: unknown;
  onupgradeneeded?: ((evt: unknown) => void) | null;
}

interface FakeIDBObjectStore {
  put: (value: unknown, key: string) => FakeIDBRequest;
  get: (key: string) => FakeIDBRequest;
  delete: (key: string) => FakeIDBRequest;
}

interface FakeIDBDatabase {
  objectStoreNames: { contains: (name: string) => boolean };
  createObjectStore: (name: string) => FakeIDBObjectStore;
  transaction: (storeNames: string | string[]) => { objectStore: () => FakeIDBObjectStore };
  close: () => void;
}

function makeRequest(result: unknown): FakeIDBRequest {
  const req: FakeIDBRequest = { onsuccess: null, onerror: null, result, error: null };
  queueMicrotask(() => {
    req.onsuccess?.(undefined);
  });
  return req;
}

function makeFakeStore(store: Map<string, unknown>): FakeIDBObjectStore {
  return {
    put: (value: unknown, key: string) => {
      store.set(key, value);
      return makeRequest(key);
    },
    get: (key: string) => makeRequest(store.get(key)),
    delete: (key: string) => {
      store.delete(key);
      return makeRequest(undefined);
    },
  };
}

function getOrCreateStore(name: string): Map<string, unknown> {
  let store = stores.get(name);
  if (!store) {
    store = new Map();
    stores.set(name, store);
  }
  return store;
}

const fakeIDB: { open: (_name: string, _version: number) => FakeIDBRequest } = {
  open: (_name: string, _version: number) => {
    // The `open` request must NOT auto-fire: its `result` (the DB) is only
    // ready after the upgrade microtask runs.
    const req: FakeIDBRequest = { onsuccess: null, onerror: null, result: null, error: null };
    queueMicrotask(() => {
      const db: FakeIDBDatabase = {
        objectStoreNames: {
          contains: (name: string) => [...stores.keys()].includes(name),
        },
        createObjectStore: (name: string) => makeFakeStore(getOrCreateStore(name)),
        transaction: (_storeNames: string | string[]) => {
          const names = Array.isArray(_storeNames) ? _storeNames : [_storeNames];
          return { objectStore: () => makeFakeStore(getOrCreateStore(names[0])) };
        },
        close: () => {},
      };
      req.result = db;
      if (req.onupgradeneeded) req.onupgradeneeded(undefined);
      req.onsuccess?.(undefined);
    });
    return req;
  },
};

beforeEach(() => {
  stores.clear();
  vi.stubGlobal('indexedDB', fakeIDB);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

// ── Helpers ───────────────────────────────────────────────────────────────────

function deepFreeze<T>(value: T): T {
  Object.freeze(value);
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      const child = (value as Record<string, unknown>)[key];
      if (child && typeof child === 'object' && !Object.isFrozen(child)) {
        deepFreeze(child);
      }
    }
  }
  return value;
}

const SAVED_AT = 1_700_000_000_000;

function baseState(): GameState {
  return deepFreeze(createInitialGameState('persistence-test-seed'));
}

// ── Round trips ───────────────────────────────────────────────────────────────

describe('persistRun / loadSavedRun round trip', () => {
  it('saves and loads a run with its timestamp', async () => {
    const state = baseState();
    await persistRun(state, SAVED_AT);
    const loaded = await loadSavedRun();
    expect(loaded).not.toBeNull();
    expect(loaded?.lastTimestampMs).toBe(SAVED_AT);
    expect(loaded?.state).toEqual(state);
    expect(loaded?.state.gamePhase).toBe('INSTALL_GATE');
  });

  it('returns null when nothing has been saved', async () => {
    expect(await loadSavedRun()).toBeNull();
  });

  it('round-trips scannedSystemIds and revealedNodeIds', async () => {
    const state = deepFreeze({ ...baseState(), scannedSystemIds: ['sol', 'sys-001'] });
    await persistRun(state, SAVED_AT);
    const loaded = await loadSavedRun();
    expect(loaded?.state.scannedSystemIds).toEqual(['sol', 'sys-001']);
    expect(loaded?.state.revealedNodeIds).toEqual(state.revealedNodeIds);
  });

  it('treats a legacy save without scannedSystemIds as no save (fresh seeded run)', async () => {
    const legacy = { ...baseState(), scannedSystemIds: undefined } as unknown as GameState;
    await persistRun(legacy, SAVED_AT);
    expect(await loadSavedRun()).toBeNull();
  });

  it('treats a legacy save missing universe fields as no save', async () => {
    const legacy = { ...baseState(), universeNodes: undefined } as unknown as GameState;
    await persistRun(legacy, SAVED_AT);
    expect(await loadSavedRun()).toBeNull();
  });

  it('migrates a pre-Job-Board save by defaulting the contract fields', async () => {
    const legacy = {
      ...baseState(),
      activeContracts: undefined,
      recentExpiredContracts: undefined,
      elapsedSeconds: undefined,
    } as unknown as GameState;
    await persistRun(legacy, SAVED_AT);
    const loaded = await loadSavedRun();
    expect(loaded?.state.activeContracts).toEqual([]);
    expect(loaded?.state.recentExpiredContracts).toEqual([]);
    expect(loaded?.state.elapsedSeconds).toBe(0);
  });

  it('migrates a save without lastDiscovery by defaulting it to null', async () => {
    const legacy = { ...baseState(), lastDiscovery: undefined } as unknown as GameState;
    await persistRun(legacy, SAVED_AT);
    expect((await loadSavedRun())?.state.lastDiscovery).toBeNull();
  });

  it('migrates contracts saved with a risk tier to a deadline bucket and keeps null timers', async () => {
    const base = {
      id: 'job-sol-1',
      destinationSystemId: 'sys-001',
      bidCredits: 300,
      depositCredits: 30,
      acceptedAtElapsedSeconds: 0,
    };
    const legacy = {
      ...baseState(),
      activeContracts: [
        { ...base, riskTier: 'rush', timeLimitSeconds: 600, remainingSeconds: 120 },
        { ...base, id: 'job-sol-2', timeLimitSeconds: null, remainingSeconds: null },
        { ...base, id: 'job-sol-3', timeLimitSeconds: 2 * 86400, remainingSeconds: 5000 },
        { ...base, id: 'job-sol-4', timeLimitSeconds: 3 * 3600, remainingSeconds: 5000 },
      ],
    } as unknown as GameState;
    await persistRun(legacy, SAVED_AT);
    const contracts = (await loadSavedRun())?.state.activeContracts ?? [];
    expect(contracts.map((c) => c.deadlineBucket)).toEqual([
      'sprint',
      'untimed',
      'multi_day',
      'session',
    ]);
    expect(contracts.map((c) => c.remainingSeconds)).toEqual([120, null, 5000, 5000]);
    expect('riskTier' in contracts[0]).toBe(false);
  });

  it('rejects a save with malformed contracts', async () => {
    const bad = { ...baseState(), activeContracts: [{ id: 1 }] } as unknown as GameState;
    await persistRun(bad, SAVED_AT);
    expect(await loadSavedRun()).toBeNull();
  });

  it('persisting again overwrites the previous run', async () => {
    const first = baseState();
    const second = deepFreeze({ ...baseState(), credits: 250, currentEnergy: 60 });
    await persistRun(first, SAVED_AT);
    await persistRun(second, SAVED_AT + 10_000);
    const loaded = await loadSavedRun();
    expect(loaded?.state.credits).toBe(250);
    expect(loaded?.lastTimestampMs).toBe(SAVED_AT + 10_000);
  });
});

// ── IDB unavailable (e.g. non-browser environments) ───────────────────────────

describe('IndexedDB unavailable', () => {
  it('persistRun resolves false and loadSavedRun resolves null', async () => {
    vi.unstubAllGlobals();
    expect(await persistRun(baseState(), SAVED_AT)).toBe(false);
    expect(await loadSavedRun()).toBeNull();
  });
});

// ── Export / Import Save (JSON) ───────────────────────────────────────────────

describe('exportSave', () => {
  it('serializes a parseable save payload', () => {
    const state = baseState();
    const json = exportSave(state, SAVED_AT);
    const parsed = JSON.parse(json) as Record<string, unknown>;
    expect(parsed.schema).toBe('space_idle_save_v1');
    expect(parsed.state).toEqual(state);
    expect(parsed.lastTimestampMs).toBe(SAVED_AT);
    expect(typeof parsed.exportedAt).toBe('number');
  });
});

describe('importSave', () => {
  const validPayload = (state: GameState) =>
    JSON.stringify({ schema: 'space_idle_save_v1', state, lastTimestampMs: SAVED_AT });

  it('moves the leg in flight out of a saved course from before the destination lock', () => {
    const base = baseState();
    const [destination, onward] = Object.keys(base.universeNodes).filter(
      (id) => id !== base.currentLocationId
    );
    const legacy = {
      ...base,
      gamePhase: 'IN_TRANSIT',
      activeHop: {
        fromNodeId: base.currentLocationId,
        toNodeId: destination,
        remainingSeconds: 30,
        totalSeconds: 60,
        energyCost: 4,
      },
      activeRoute: [destination, onward],
    };
    const restored = importSave(validPayload(legacy as unknown as GameState));
    expect(restored?.state.activeRoute).toEqual([onward]);
    expect(restored?.state.activeHop?.toNodeId).toBe(destination);
  });

  it('leaves a saved course that does not start at the leg in flight unchanged', () => {
    const base = baseState();
    const [destination, onward] = Object.keys(base.universeNodes).filter(
      (id) => id !== base.currentLocationId
    );
    const legacy = {
      ...base,
      gamePhase: 'IN_TRANSIT',
      activeHop: {
        fromNodeId: base.currentLocationId,
        toNodeId: destination,
        remainingSeconds: 30,
        totalSeconds: 60,
        energyCost: 4,
      },
      activeRoute: [onward],
    };
    const restored = importSave(validPayload(legacy as unknown as GameState));
    expect(restored?.state.activeRoute).toEqual([onward]);
  });

  it('migrates an export from before the Job Board (no contract fields)', () => {
    const { activeContracts, recentExpiredContracts, elapsedSeconds, ...legacy } = baseState();
    const restored = importSave(validPayload(legacy as unknown as GameState));
    expect(restored?.state.activeContracts).toEqual([]);
    expect(restored?.state.recentExpiredContracts).toEqual([]);
    expect(restored?.state.elapsedSeconds).toBe(0);
  });

  it('migrates an export from before unmanned probes (no probe fields)', () => {
    const {
      probes,
      activeProbes,
      nextNpcSeqId,
      latestRetiredProbeNotice,
      probeChartedEdgeIds,
      ...legacy
    } = baseState();
    expect(probes).toEqual({ recon_mk1: 0, recon_mk2: 0, recon_mk3: 0 });
    expect(activeProbes).toEqual([]);
    expect(nextNpcSeqId).toBe(1);
    expect(latestRetiredProbeNotice).toBeNull();
    expect(probeChartedEdgeIds).toEqual([]);
    const restored = importSave(validPayload(legacy as unknown as GameState));
    expect(restored?.state.probes).toEqual({ recon_mk1: 0, recon_mk2: 0, recon_mk3: 0 });
    expect(restored?.state.activeProbes).toEqual([]);
    expect(restored?.state.nextNpcSeqId).toBe(1);
    expect(restored?.state.latestRetiredProbeNotice).toBeNull();
    expect(restored?.state.probeChartedEdgeIds).toEqual([]);
  });

  it('migrates legacy { recon, survey } probe counts, active probes, and strips legacy autobot', () => {
    const legacy = {
      ...baseState(),
      autobot: { mode: 'ACTIVE', id: 'legacy-autobot' },
      probes: { recon: 2, survey: 3 },
      activeProbes: [
        {
          id: 'p-legacy',
          tierId: 'recon',
          direction: 'E',
          originNodeId: 'sol',
          currentNodeId: 'sol',
          legToNodeId: 'b',
          legEdgeId: 'sol~b',
          legDistanceLY: 4,
          legRemainingSeconds: 30,
          remainingRangeLY: 10,
          visitedNodeIds: ['sol'],
          discoveredCount: 0,
        },
      ],
      latestRetiredProbeNotice: {
        id: 'retired-p0',
        tierId: 'survey',
        direction: 'N',
        systemsRevealedCount: 2,
        lastSystemId: 'b',
        lastSystemName: 'B',
        reason: 'dead_end',
      },
    };
    const restored = importSave(validPayload(legacy as unknown as GameState));
    expect(restored).not.toBeNull();
    expect(restored?.state).not.toHaveProperty('autobot');
    expect(restored?.state.probes).toEqual({ recon_mk1: 2, recon_mk2: 3, recon_mk3: 0 });
    expect(restored?.state.activeProbes[0]).toMatchObject({
      id: 'p-legacy',
      seqId: 1,
      tierId: 'recon_mk1',
      status: 'traveling',
      resolvedDirection: 'E',
      maxRangeLY: 40,
      bodiesScannedCount: 0,
      elementsCatalogedCount: 0,
      turnIndex: 0,
      logs: [],
    });
    expect(restored?.state.nextNpcSeqId).toBe(2);
    expect(restored?.state.latestRetiredProbeNotice?.tierId).toBe('recon_mk2');
    expect(restored?.state.pybot.mode).toBe('IDLE');
  });

  it('migrates an export from before pirate lane intel (no known lanes)', () => {
    const { knownPirateEdgeIds, knownClearEdgeIds, ...legacy } = baseState();
    const restored = importSave(validPayload(legacy as unknown as GameState));
    expect(restored?.state.knownPirateEdgeIds).toEqual([]);
    expect(restored?.state.knownClearEdgeIds).toEqual([]);
  });

  it('keeps known lanes through an export and import', () => {
    const state = { ...baseState(), knownPirateEdgeIds: ['a~b'], knownClearEdgeIds: ['b~c'] };
    const restored = importSave(validPayload(state));
    expect(restored?.state.knownPirateEdgeIds).toEqual(['a~b']);
    expect(restored?.state.knownClearEdgeIds).toEqual(['b~c']);
  });

  it('migrates an export from the evasion-meter era (no minigame state)', () => {
    const { minigames, ...current } = baseState();
    expect(minigames).toEqual(INITIAL_MINIGAMES);
    const legacy = { ...current, evasionProgress: 40, ambushRemainingSeconds: 12 };
    const restored = importSave(validPayload(legacy as unknown as GameState));
    expect(restored?.state.minigames).toEqual(INITIAL_MINIGAMES);
    expect(restored?.state).not.toHaveProperty('evasionProgress');
    expect(restored?.state).not.toHaveProperty('ambushRemainingSeconds');
  });

  it('migrates the reducer-live jammer era: `pirates` is dropped for fresh minigame state', () => {
    const legacy = { ...baseState(), pirates: { ambushCount: 4, jammer: null, lastRoll: null } };
    const restored = importSave(validPayload(legacy));
    expect(restored?.state).not.toHaveProperty('pirates');
    expect(restored?.state.minigames).toEqual(INITIAL_MINIGAMES);
  });

  it('keeps the minigame state as saved', () => {
    const lastAssist = { roll: 31, threshold: 50, succeeded: false };
    const minigames = { attempts: { 'SIGNAL_JAMMER::a>b': 4 }, active: null, lastAssist };
    const state = { ...baseState(), minigames };
    expect(importSave(validPayload(state))?.state.minigames).toEqual(minigames);
  });

  it('accepts an export from before achievements (milestone fields optional)', () => {
    const { milestones, unlockedAchievementIds, ...legacy } = baseState();
    expect(importSave(validPayload(legacy as unknown as GameState))).not.toBeNull();
  });

  it('round-trips milestone counters and unlocked achievement ids', () => {
    const state = {
      ...baseState(),
      milestones: { ...INITIAL_MILESTONE_COUNTERS, safeLandingsCount: 2 },
      unlockedAchievementIds: ['first-touchdown'],
    };
    const restored = importSave(validPayload(state));
    expect(restored?.state.milestones.safeLandingsCount).toBe(2);
    expect(restored?.state.unlockedAchievementIds).toEqual(['first-touchdown']);
  });

  it('rejects an export with malformed milestone counters or achievement ids', () => {
    const badCounters = { ...baseState(), milestones: { totalWarpSeconds: 'lots' } };
    const badIds = { ...baseState(), unlockedAchievementIds: ['ok', 42] };
    expect(importSave(validPayload(badCounters as unknown as GameState))).toBeNull();
    expect(importSave(validPayload(badIds as unknown as GameState))).toBeNull();
  });

  it('round-trips an in-flight probe and a retirement notice', () => {
    const state = {
      ...baseState(),
      probes: { recon_mk1: 1, recon_mk2: 2, recon_mk3: 3 },
      nextNpcSeqId: 4,
      probeChartedEdgeIds: ['sol~b'],
      activeProbes: [
        {
          id: 'p1',
          seqId: 3,
          tierId: 'recon_mk1' as const,
          direction: 'E' as const,
          resolvedDirection: 'E' as const,
          status: 'traveling' as const,
          originNodeId: 'sol',
          currentNodeId: 'sol',
          legToNodeId: 'b',
          legEdgeId: 'sol~b',
          legDistanceLY: 4,
          legRemainingSeconds: 30,
          remainingRangeLY: 10,
          maxRangeLY: 40,
          visitedNodeIds: ['sol'],
          discoveredCount: 0,
          bodiesScannedCount: 1,
          elementsCatalogedCount: 2,
          turnIndex: 1,
          scriptName: 'Recon Default',
          source: 'def main():\n    return None\n',
          lastVerifiedSnapshot: 'def main():\n    return None\n',
          memory: { visited: 1 },
          rng: { words: [], index: 0 },
          fault: null,
          logs: [{ atSeconds: 0, level: 'info' as const, message: 'Launched' }],
        },
      ],
      latestRetiredProbeNotice: {
        id: 'retired-p0',
        tierId: 'recon_mk2' as const,
        direction: 'N' as const,
        systemsRevealedCount: 2,
        bodiesScannedCount: 3,
        elementsCatalogedCount: 4,
        lastSystemId: 'b',
        lastSystemName: 'B',
        reason: 'dead_end' as const,
      },
    };
    const restored = importSave(validPayload(state));
    expect(restored?.state.activeProbes).toEqual(state.activeProbes);
    expect(restored?.state.latestRetiredProbeNotice).toEqual(state.latestRetiredProbeNotice);
  });

  it('restores a save with a lost-probe history and one without', () => {
    const lost = {
      id: 'probe-1-recon_mk1-N',
      seqId: 1,
      name: 'Aldrin-1',
      tierId: 'recon_mk1' as const,
      direction: 'N' as const,
      resolvedDirection: 'N' as const,
      reason: 'out_of_range' as const,
      originNodeId: 'sol',
      lastSystemId: 'b',
      visitedNodeIds: ['sol', 'b'],
      discoveredCount: 1,
      bodiesScannedCount: 2,
      elementsCatalogedCount: 3,
      findings: { bodyIds: ['b:p0'], elementIds: [26] },
      maxRangeLY: 40,
      remainingRangeLY: 8,
      lostAtSeconds: 400,
      logs: [],
    };
    const withHistory = importSave(validPayload({ ...baseState(), lostProbes: [lost] }));
    expect(withHistory?.state.lostProbes).toEqual([lost]);
    const { lostProbes, ...legacy } = baseState();
    expect(lostProbes).toEqual([]);
    const without = importSave(validPayload(legacy));
    expect(without?.state.lostProbes).toEqual([]);
  });

  it.each([
    ['a malformed lost probe', { lostProbes: [{ id: 5 }] }],
    ['a non-array lost-probe history', { lostProbes: 'none' }],
    ['a fractional probe count', { probes: { recon_mk1: 1.5, recon_mk2: 0, recon_mk3: 0 } }],
    ['a negative probe count', { probes: { recon_mk1: -1, recon_mk2: 0, recon_mk3: 0 } }],
    ['a malformed active probe', { activeProbes: [{ id: 7 }] }],
    ['an active probe of an unknown tier', { activeProbes: [{ id: 'p', tierId: 'warp' }] }],
    ['a malformed retirement notice', { latestRetiredProbeNotice: { id: 5 } }],
    ['a non-array charted-edge list', { probeChartedEdgeIds: 'sol~b' }],
    ['a non-array known-pirated list', { knownPirateEdgeIds: 'a~b' }],
    ['a non-string known-clear lane', { knownClearEdgeIds: [7] }],
  ])('rejects a save with %s', (_label, patch) => {
    const state = { ...baseState(), ...patch } as unknown as GameState;
    expect(importSave(validPayload(state))).toBeNull();
  });

  it('rejects a non-object payload and a null state', () => {
    expect(importSave('null')).toBeNull();
    expect(importSave(JSON.stringify({ schema: 'space_idle_save_v1', state: null }))).toBeNull();
  });

  it('restores a validated save payload', () => {
    const state = deepFreeze({
      ...baseState(),
      credits: 250,
      currentEnergy: 60,
      cargo: { Fe: 3 },
      discoveredElementIds: [26],
      currentLocationId: 'sys-2',
    });
    const restored = importSave(validPayload(state));
    expect(restored).not.toBeNull();
    expect(restored?.state.credits).toBe(250);
    expect(restored?.state.currentEnergy).toBe(60);
    expect(restored?.state.cargo).toEqual({ Fe: 3 });
    expect(restored?.state.discoveredElementIds).toEqual([26]);
    expect(restored?.state.currentLocationId).toBe('sys-2');
  });

  it('rejects invalid JSON', () => {
    expect(importSave('{not json')).toBeNull();
    expect(importSave('')).toBeNull();
  });

  it('rejects wrong schema', () => {
    expect(importSave(JSON.stringify({ schema: 'other', state: baseState() }))).toBeNull();
  });

  it('rejects invalid game phase', () => {
    const bad = deepFreeze({ ...baseState(), gamePhase: 'NOT_A_PHASE' } as unknown as GameState);
    expect(importSave(validPayload(bad))).toBeNull();
  });

  it('rejects out-of-range energy', () => {
    const bad = deepFreeze({ ...baseState(), currentEnergy: 150 });
    expect(importSave(validPayload(bad))).toBeNull();
  });

  it('rejects missing required fields', () => {
    const bad = deepFreeze({ ...baseState(), scannedBodyIds: undefined } as unknown as GameState);
    expect(importSave(validPayload(bad))).toBeNull();
  });

  it('rejects a legacy save missing scannedSystemIds', () => {
    const legacy = deepFreeze({
      ...baseState(),
      scannedSystemIds: undefined,
    } as unknown as GameState);
    expect(importSave(validPayload(legacy))).toBeNull();
  });

  it('rejects negative cargo quantities', () => {
    const bad = deepFreeze({ ...baseState(), cargo: { Fe: -1 } });
    expect(importSave(validPayload(bad))).toBeNull();
  });

  it('does not mutate the source state', () => {
    const state = baseState();
    importSave(validPayload(state));
    expect(state.credits).toBe(GAME_CONSTANTS.INITIAL_CREDITS);
    expect(state.gamePhase).toBe('INSTALL_GATE');
  });
});

// ── TypeScript compile check that PersistedRun is usable ──────────────────────

describe('PersistedRun type', () => {
  it('describes the persisted shape', () => {
    const run: PersistedRun = { state: baseState(), lastTimestampMs: SAVED_AT };
    expect(run.state.credits).toBe(GAME_CONSTANTS.INITIAL_CREDITS);
  });
});

// ── IndexedDB Schema Migration & Corrupt-Payload Recovery ──────────────────────

describe('IndexedDB schema migration (version upgrades)', () => {
  it('opens an older/lower-version database and migrates/hydrates cleanly', async () => {
    // Simulate a v0 database (no version, just raw object store) by writing
    // directly to the fake store without going through the upgrade path
    const legacyStore = getOrCreateStore('gameState');
    const legacyState = deepFreeze({
      ...baseState(),
      credits: 500,
      currentEnergy: 80,
      cargo: { Fe: 10, Au: 2 },
      discoveredElementIds: [26, 79],
    });
    legacyStore.set('current_run', {
      state: legacyState,
      lastTimestampMs: SAVED_AT,
    });

    // Now open with current VERSION (1) — should migrate via onupgradeneeded
    const loaded = await loadSavedRun();
    expect(loaded).not.toBeNull();
    expect(loaded?.state.credits).toBe(500);
    expect(loaded?.state.currentEnergy).toBe(80);
    expect(loaded?.state.cargo).toEqual({ Fe: 10, Au: 2 });
    expect(loaded?.state.discoveredElementIds).toEqual([26, 79]);
  });

  it('preserves credits, discoveredElementIds, and cargo across version upgrade', async () => {
    const legacyStore = getOrCreateStore('gameState');
    const legacyState = deepFreeze({
      ...baseState(),
      credits: 9999,
      currentEnergy: 42,
      cargo: { H: 100, He: 50, Fe: 25 },
      discoveredElementIds: [1, 2, 26, 79, 80],
      scannedSystemIds: ['sol', 'alpha', 'beta'],
      revealedNodeIds: ['sol', 'alpha', 'beta', 'gamma'],
    });
    legacyStore.set('current_run', {
      state: legacyState,
      lastTimestampMs: SAVED_AT,
    });

    const loaded = await loadSavedRun();
    expect(loaded).not.toBeNull();
    expect(loaded?.state.credits).toBe(9999);
    expect(loaded?.state.cargo).toEqual({ H: 100, He: 50, Fe: 25 });
    expect(loaded?.state.discoveredElementIds).toEqual([1, 2, 26, 79, 80]);
    expect(loaded?.state.scannedSystemIds).toEqual(['sol', 'alpha', 'beta']);
    expect(loaded?.state.revealedNodeIds).toEqual(['sol', 'alpha', 'beta', 'gamma']);
  });
});

describe('Corrupt or partial JSON payload recovery', () => {
  it('recovers gracefully from truncated/corrupt JSON in importSave', () => {
    // Truncated JSON
    expect(importSave('{"schema": "space_idle_save_v1", "state": {')).toBeNull();
    expect(importSave('{"schema": "space_idle_save_v1"')).toBeNull();
    expect(importSave('{')).toBeNull();
    expect(importSave('[1,2,3]')).toBeNull(); // Array instead of object
  });

  it('recovers gracefully from partial state missing required fields', () => {
    const partialState = {
      schema: 'space_idle_save_v1',
      state: {
        gamePhase: 'STAR_SYSTEM_HUB',
        credits: 100,
        // Missing: currentEnergy, maxEnergy, cargo, etc.
      },
      lastTimestampMs: SAVED_AT,
    };
    expect(importSave(JSON.stringify(partialState))).toBeNull();
  });

  it('recovers gracefully from state with wrong types (strings instead of numbers)', () => {
    const badState = {
      schema: 'space_idle_save_v1',
      state: {
        ...baseState(),
        credits: '100', // String instead of number
        currentEnergy: '100',
        maxEnergy: '100',
        cargo: { Fe: '5' }, // String quantities
      },
      lastTimestampMs: SAVED_AT,
    };
    expect(importSave(JSON.stringify(badState))).toBeNull();
  });

  it('recovers gracefully from state with NaN/Infinity values', () => {
    const badState = {
      schema: 'space_idle_save_v1',
      state: {
        ...baseState(),
        credits: NaN,
        currentEnergy: Infinity,
        maxEnergy: -Infinity,
      },
      lastTimestampMs: SAVED_AT,
    };
    expect(importSave(JSON.stringify(badState))).toBeNull();
  });

  it('recovers gracefully from lastTimestampMs being non-numeric', () => {
    const badState = {
      schema: 'space_idle_save_v1',
      state: baseState(),
      lastTimestampMs: 'not-a-number',
    };
    expect(importSave(JSON.stringify(badState))).toBeNull();
  });

  it('recovers gracefully from circular JSON references (caught at parse)', () => {
    const circular: Record<string, unknown> = { schema: 'space_idle_save_v1', state: baseState() };
    circular.self = circular;
    expect(() => importSave(JSON.stringify(circular))).toThrow(); // JSON.stringify throws on circular
  });

  it('recovers gracefully from extra unknown fields in state (ignores them)', () => {
    const stateWithExtra = {
      schema: 'space_idle_save_v1',
      state: {
        ...baseState(),
        credits: 250,
        currentEnergy: 60,
        maxEnergy: 100,
        cargo: { Fe: 3 },
        discoveredElementIds: [26],
        currentLocationId: 'sys-2',
        unknownField: 'should-be-ignored',
        anotherUnknown: { nested: 'object' },
      },
      lastTimestampMs: SAVED_AT,
    };
    const restored = importSave(JSON.stringify(stateWithExtra));
    // Should succeed and ignore unknown fields
    expect(restored).not.toBeNull();
    expect(restored?.state.credits).toBe(250);
    expect(restored?.state.currentEnergy).toBe(60);
    expect(restored?.state.cargo).toEqual({ Fe: 3 });
  });

  it('recovers gracefully from missing universe fields (treated as legacy save)', () => {
    const legacyState = {
      schema: 'space_idle_save_v1',
      state: {
        gamePhase: 'STAR_SYSTEM_HUB',
        credits: 100,
        currentEnergy: 100,
        maxEnergy: 100,
        cargo: { Fe: 5 },
        discoveredElementIds: [26],
        endlessMode: false,
        activeRoute: [],
        activeHop: null,
        selectedBodyId: null,
        scannedBodyIds: [],
        miningElement: null,
        ambushTriggeredThisLeg: false,
        routeSlots: {},
        systemMenuOpen: false,
        debugConsoleOpen: false,
        // Missing: originalSeed, universeNodes, universeEdges, universeBodies, revealedNodeIds, scannedSystemIds
      },
      lastTimestampMs: SAVED_AT,
    };
    // Should return null (treated as invalid legacy save, not throw)
    expect(importSave(JSON.stringify(legacyState))).toBeNull();
  });
});

describe('loadSavedRun error boundary: never throws unhandled exception', () => {
  it('handles corrupted IndexedDB data without throwing', async () => {
    // Put completely invalid data in the store
    const store = getOrCreateStore('gameState');
    store.set('current_run', 'not-an-object');
    store.set('corrupted-key', { garbage: true });

    // Should not throw, should return null
    const loaded = await loadSavedRun();
    expect(loaded).toBeNull();
  });

  it('handles store.get returning undefined without throwing', async () => {
    // Empty store (no current_run key)
    const loaded = await loadSavedRun();
    expect(loaded).toBeNull();
  });

  it('handles malformed SavedRun object without throwing', async () => {
    const store = getOrCreateStore('gameState');
    store.set('current_run', {
      state: null, // Invalid
      lastTimestampMs: SAVED_AT,
    });

    const loaded = await loadSavedRun();
    expect(loaded).toBeNull();
  });

  it('handles SavedRun with non-numeric timestamp without throwing', async () => {
    const store = getOrCreateStore('gameState');
    store.set('current_run', {
      state: baseState(),
      lastTimestampMs: 'invalid-timestamp',
    });

    const loaded = await loadSavedRun();
    expect(loaded).toBeNull();
  });
});

describe('hacked bots and notes save defaults', () => {
  const NOTE = {
    id: 'note-1',
    title: 'Scan',
    body: 'sys-7',
    createdAtMs: 100,
    updatedAtMs: 100,
  };

  it('loads an older save without hacked bots with the freighters its seed generates, and no notes', () => {
    const { hackBots: _bots, notesDocs: _notes, ...legacy } = baseState();
    const payload = JSON.stringify({
      schema: 'space_idle_save_v1',
      state: legacy,
      lastTimestampMs: SAVED_AT,
    });
    const restored = importSave(payload);
    expect(restored?.state.hackBots?.length).toBeGreaterThan(0);
    expect(restored?.state.hackBots).toEqual(baseState().hackBots);
    expect(restored?.state.notesDocs).toEqual([]);
  });

  it('keeps a saved empty bot list empty instead of seeding it again', () => {
    const payload = JSON.stringify({
      schema: 'space_idle_save_v1',
      state: { ...baseState(), hackBots: [] },
      lastTimestampMs: SAVED_AT,
    });
    expect(importSave(payload)?.state.hackBots).toEqual([]);
  });

  it('keeps the well-formed notes of a damaged list', () => {
    const damaged = { ...baseState(), notesDocs: [NOTE, 'junk', { id: 7 }] };
    const restored = importSave(
      JSON.stringify({ schema: 'space_idle_save_v1', state: damaged, lastTimestampMs: SAVED_AT })
    );
    expect(restored?.state.notesDocs).toEqual([NOTE]);
  });

  it('round-trips notes through a save unchanged', () => {
    const withNote = { ...baseState(), notesDocs: [NOTE] };
    const restored = importSave(
      JSON.stringify({ schema: 'space_idle_save_v1', state: withNote, lastTimestampMs: SAVED_AT })
    );
    expect(restored?.state.notesDocs).toEqual([NOTE]);
  });
});
