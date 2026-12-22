/**
 * Property-based hostile-payload fuzzing (fast-check) for every non-save persisted
 * browser store and Captain's Log UI formatter.
 *
 * IndexedDB records written by older app versions (`space_idle_logs`, `pybot_library_db`,
 * `pybot_console_db`, `pybot_vmlog_db`) and `localStorage` preferences (`desktopPrefs`)
 * are untrusted data on boot. None of their readers or formatters may ever throw.
 */
import fc from 'fast-check';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildLogEntries } from '@/app/viewModels';
import {
  formatContractExpiredEntries,
  formatLogEntry,
  PLAIN_LOG_NAMES,
  type RawLogEntry,
} from '@/components/layout/drawer/logFormat';
import { parseDesktopPrefs } from '@/lib/desktopPrefs';
import type { LogEntry as LogEntryRecord } from '@/lib/logStorage';
import { formatProbeLaunch, formatProbePurchase, probeName } from '@/lib/probeView';
import { hydratePyBotConsole } from '@/lib/pybotConsole';
import { hydratePyBotLibrary, resetPyBotLibraryForTests } from '@/lib/pybotLibrary';
import { clearPyBotVmLog, hydratePyBotVmLog } from '@/lib/pybotVmLog';
import { fuzzRuns, fuzzSeed } from '@/test/fuzzBudget';

const NUM_RUNS = fuzzRuns(150);
const FUZZ_SEED = fuzzSeed(20261222);
const fcOptions = { numRuns: NUM_RUNS, seed: FUZZ_SEED } as const;

const KNOWN_AND_LEGACY_ACTIONS = [
  'BUY_PROBE',
  'LAUNCH_PROBE',
  'DISMISS_PROBE_NOTICE',
  'UPDATE_PROBE_SCRIPT',
  'PROBE_STEP',
  'PROBE_CLEAR_FAULT',
  'EXECUTE_TRADE',
  'ENGAGE_WARP',
  'ACCEPT_CONTRACT',
  'COMPLETE_CONTRACT',
  'ACKNOWLEDGE_PIRATE_LOSS',
  'PIRATE_BREACH',
  'MINIGAME_SUBMIT',
  'MINIGAME_ASSIST',
  'ENTER_SPACEPORT',
  'UNDOCK_TO_ORBIT',
  'SELECT_BODY',
  'START_OR_ADVANCE_SCAN',
  'SELECT_MINING_ELEMENT',
  'SCAN_CURRENT_SYSTEM',
  'CHART_FRONTIER_EDGE',
  'PYBOT_ACTIVATE',
  'PYBOT_PAUSE',
  'PYBOT_RESUME',
  'PYBOT_DEACTIVATE',
  'PYBOT_RESET_MEMORY',
  'PYBOT_STEP',
  'TICK',
  'TIME_SKIP_CLICK',
  'SET_AUTOBOT_MODE',
  'RECORD_AUTOBOT_STEP',
  'START_AUTOBOT_CHARTER',
] as const;

const HOSTILE_TIER_IDS = [
  'recon',
  'survey',
  'recon_mk1',
  'recon_mk2',
  'recon_mk3',
  '',
  '__proto__',
  'constructor',
  'toString',
  'unknown_tier',
] as const;

const hostileValue = fc.oneof(
  fc.constant(null),
  fc.constant(undefined),
  fc.boolean(),
  fc.integer(),
  fc.double({ noNaN: false }),
  fc.string({ maxLength: 24 }),
  fc.constantFrom(...HOSTILE_TIER_IDS),
  fc.array(fc.oneof(fc.string({ maxLength: 12 }), fc.integer(), fc.constant(null)), {
    maxLength: 4,
  }),
  fc.dictionary(
    fc.string({ maxLength: 12 }),
    fc.oneof(fc.string({ maxLength: 12 }), fc.integer()),
    {
      maxKeys: 4,
    }
  )
);

const hostilePayload = fc.dictionary(
  fc.oneof(
    fc.constantFrom(
      'tierId',
      'direction',
      'probeId',
      'scriptName',
      'fault',
      'logs',
      'contract',
      'contractId',
      'price',
      'quantity',
      'symbol',
      'bodyId',
      'commit',
      'actions',
      'kind',
      'reason'
    ),
    fc.string({ maxLength: 10 })
  ),
  hostileValue,
  { maxKeys: 6 }
);

const hostileDiffEntry = fc.record({
  prev: hostileValue,
  next: hostileValue,
});

const hostileStateDiff = fc.dictionary(
  fc.oneof(
    fc.constantFrom(
      'latestRetiredProbeNotice',
      'recentExpiredContracts',
      'revealedNodeIds',
      'knownPirateEdgeIds',
      'scannedBodyIds',
      'discoveredElementIds',
      'cargo',
      'credits',
      'currentEnergy',
      'activeHop',
      'activeContracts',
      'minigames'
    ),
    fc.string({ maxLength: 10 })
  ),
  hostileDiffEntry,
  { maxKeys: 5 }
);

const hostileLogEntry = fc.record({
  seq: fc.integer({ min: 0, max: 10000 }),
  timestampMs: fc.integer({ min: 0, max: 2_000_000_000_000 }),
  fromPhase: fc.oneof(
    fc.constantFrom(
      'STAR_SYSTEM_HUB',
      'SPACEPORT_MARKET',
      'IN_TRANSIT',
      'MINIGAME',
      'PIRATE_LOSS',
      'UNSAFE_RECOVERY',
      'LANDING_APPROACH'
    ),
    fc.string({ maxLength: 16 })
  ),
  toPhase: fc.oneof(
    fc.constantFrom(
      'STAR_SYSTEM_HUB',
      'SPACEPORT_WELCOME',
      'IN_TRANSIT',
      'MINIGAME',
      'LANDED_MINING',
      'PIRATE_LOSS'
    ),
    fc.string({ maxLength: 16 })
  ),
  action: fc.oneof(
    fc.constant(undefined),
    fc.record({
      type: fc.oneof(fc.constantFrom(...KNOWN_AND_LEGACY_ACTIONS), fc.string({ maxLength: 20 })),
      payload: fc.oneof(fc.constant(undefined), hostilePayload),
    })
  ),
  stateDiff: hostileStateDiff,
});

function stubIndexedDbRead(result: unknown): void {
  const fakeStore = {
    get: () => {
      const req: { result: unknown; onsuccess?: () => void; onerror?: () => void } = { result };
      queueMicrotask(() => req.onsuccess?.());
      return req;
    },
    getAll: () => {
      const req: { result: unknown; onsuccess?: () => void; onerror?: () => void } = { result };
      queueMicrotask(() => req.onsuccess?.());
      return req;
    },
  };
  const fakeDb = {
    objectStoreNames: { contains: () => true },
    transaction: () => {
      const tx: {
        objectStore: () => typeof fakeStore;
        oncomplete?: () => void;
        onerror?: () => void;
      } = { objectStore: () => fakeStore };
      queueMicrotask(() => tx.oncomplete?.());
      return tx;
    },
    close: () => undefined,
  };
  vi.stubGlobal('indexedDB', {
    open: () => {
      const req: {
        result: typeof fakeDb;
        onsuccess?: () => void;
        onerror?: () => void;
        onupgradeneeded?: () => void;
        onblocked?: () => void;
      } = { result: fakeDb };
      queueMicrotask(() => req.onsuccess?.());
      return req;
    },
  });
}

describe('persisted log and probe formatter hostile-payload fuzz', () => {
  it('formatLogEntry, buildLogEntries, and formatContractExpiredEntries never throw on arbitrary entries', () => {
    fc.assert(
      fc.property(hostileLogEntry, (entry) => {
        const raw = entry as RawLogEntry;
        expect(() => formatLogEntry(raw, PLAIN_LOG_NAMES)).not.toThrow();
        expect(() => buildLogEntries([entry as LogEntryRecord], PLAIN_LOG_NAMES)).not.toThrow();
        expect(() => formatContractExpiredEntries(raw, (notice) => notice.id)).not.toThrow();
      }),
      fcOptions
    );
  });

  it('probeName, formatProbePurchase, and formatProbeLaunch never throw on arbitrary strings', () => {
    fc.assert(
      fc.property(
        fc.oneof(fc.constantFrom(...HOSTILE_TIER_IDS), fc.string({ maxLength: 32 })),
        fc.string({ maxLength: 16 }),
        (tierId, direction) => {
          expect(probeName(tierId).length).toBeGreaterThan(0);
          expect(formatProbePurchase(tierId).length).toBeGreaterThan(0);
          expect(formatProbeLaunch(tierId, direction).length).toBeGreaterThan(0);
        }
      ),
      fcOptions
    );
  });
});

describe('auxiliary browser store hydration hostile-payload fuzz', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetPyBotLibraryForTests();
    clearPyBotVmLog();
  });

  it('parseDesktopPrefs never throws and always returns valid prefs for arbitrary strings', () => {
    fc.assert(
      fc.property(fc.oneof(fc.constant(null), fc.string({ maxLength: 120 })), (raw) => {
        const prefs = parseDesktopPrefs(raw);
        expect(prefs.density).toMatch(/^(compact|dense)$/);
        expect(Number.isFinite(prefs.splitPercent)).toBe(true);
      }),
      fcOptions
    );
  });

  it('hydratePyBotVmLog filters arbitrary corrupted rings without throwing', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.oneof(fc.constant(null), fc.array(hostileValue, { maxLength: 10 })),
        async (ring) => {
          const entries = await hydratePyBotVmLog({
            load: () => Promise.resolve(ring),
            save: () => undefined,
          });
          expect(Array.isArray(entries)).toBe(true);
        }
      ),
      { numRuns: Math.min(40, NUM_RUNS), seed: FUZZ_SEED }
    );
  });

  it('hydratePyBotLibrary and hydratePyBotConsole never throw on corrupted IndexedDB payloads', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.oneof(hostileValue, fc.array(hostileValue, { maxLength: 8 })),
        async (payload) => {
          stubIndexedDbRead(payload);
          const scripts = await hydratePyBotLibrary();
          const lines = await hydratePyBotConsole();
          expect(scripts.length).toBeGreaterThan(0);
          expect(Array.isArray(lines)).toBe(true);
        }
      ),
      { numRuns: Math.min(30, NUM_RUNS), seed: FUZZ_SEED }
    );
  });
});
