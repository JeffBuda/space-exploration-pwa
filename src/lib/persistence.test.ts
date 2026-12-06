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
import { persistRun, loadSavedRun, exportSave, importSave, type PersistedRun } from './persistence';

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

function makeRequest<T>(result: T): FakeIDBRequest {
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
    const parsed = JSON.parse(json);
    expect(parsed.schema).toBe('space_idle_save_v1');
    expect(parsed.state).toEqual(state);
    expect(parsed.lastTimestampMs).toBe(SAVED_AT);
    expect(typeof parsed.exportedAt).toBe('number');
  });
});

describe('importSave', () => {
  const validPayload = (state: GameState) =>
    JSON.stringify({ schema: 'space_idle_save_v1', state, lastTimestampMs: SAVED_AT });

  it('migrates an export from before the Job Board (no contract fields)', () => {
    const { activeContracts, recentExpiredContracts, elapsedSeconds, ...legacy } = baseState();
    void [activeContracts, recentExpiredContracts, elapsedSeconds];
    const restored = importSave(validPayload(legacy as unknown as GameState));
    expect(restored?.state.activeContracts).toEqual([]);
    expect(restored?.state.recentExpiredContracts).toEqual([]);
    expect(restored?.state.elapsedSeconds).toBe(0);
  });

  it('migrates an export from before unmanned probes (no probe fields)', () => {
    const { probes, activeProbes, latestRetiredProbeNotice, probeChartedEdgeIds, ...legacy } =
      baseState();
    void [probes, activeProbes, latestRetiredProbeNotice, probeChartedEdgeIds];
    const restored = importSave(validPayload(legacy as unknown as GameState));
    expect(restored?.state.probes).toEqual({ recon: 0, survey: 0 });
    expect(restored?.state.activeProbes).toEqual([]);
    expect(restored?.state.latestRetiredProbeNotice).toBeNull();
    expect(restored?.state.probeChartedEdgeIds).toEqual([]);
  });

  it('round-trips an in-flight probe and a retirement notice', () => {
    const state = {
      ...baseState(),
      probes: { recon: 1, survey: 2 },
      probeChartedEdgeIds: ['sol~b'],
      activeProbes: [
        {
          id: 'p1',
          tierId: 'recon' as const,
          direction: 'E' as const,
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
        tierId: 'survey' as const,
        direction: 'N' as const,
        systemsRevealedCount: 2,
        lastSystemId: 'b',
        lastSystemName: 'B',
        reason: 'dead_end' as const,
      },
    };
    const restored = importSave(validPayload(state));
    expect(restored?.state.activeProbes).toEqual(state.activeProbes);
    expect(restored?.state.latestRetiredProbeNotice).toEqual(state.latestRetiredProbeNotice);
  });

  it.each([
    ['a fractional probe count', { probes: { recon: 1.5, survey: 0 } }],
    ['a negative probe count', { probes: { recon: -1, survey: 0 } }],
    ['a malformed active probe', { activeProbes: [{ id: 7 }] }],
    ['an active probe of an unknown tier', { activeProbes: [{ id: 'p', tierId: 'warp' }] }],
    ['a malformed retirement notice', { latestRetiredProbeNotice: { id: 5 } }],
    ['a non-array charted-edge list', { probeChartedEdgeIds: 'sol~b' }],
  ])('rejects a save with %s', (_label, patch) => {
    const state = { ...baseState(), ...patch } as unknown as GameState;
    expect(importSave(validPayload(state))).toBeNull();
  });

  it('rejects a non-object payload and a null state', () => {
    expect(importSave('null')).toBeNull();
    expect(importSave(JSON.stringify({ schema: 'space_idle_save_v1', state: null }))).toBeNull();
  });

  it('restores a validated save payload', async () => {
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
    expect(state.credits).toBe(100);
    expect(state.gamePhase).toBe('INSTALL_GATE');
  });
});

// ── TypeScript compile check that PersistedRun is usable ──────────────────────

describe('PersistedRun type', () => {
  it('describes the persisted shape', () => {
    const run: PersistedRun = { state: baseState(), lastTimestampMs: SAVED_AT };
    expect(run.state.credits).toBe(100);
  });
});
