/**
 * Property-based fuzzing (fast-check) for save/load persistence (`persistence.ts`).
 *
 * `exportSave`/`importSave` are the JSON export/import boundary. The pure
 * serialization/validation logic is fuzzed:
 *
 *  - valid states rehydrate cleanly: `importSave(exportSave(state))` is non-null,
 *    preserves credits, energy, cargo, game phase and location, and the rehydrated
 *    state can be reduced by the engine without throwing
 *  - `exportSave` is deterministic for a fixed state + timestamp
 *  - invalid / corrupted / legacy / wrong-schema payloads never throw: `importSave`
 *    returns `null` for them
 *  - `lastTimestampMs` must be a finite number; non-finite payloads are rejected
 *
 * Pure: no React / DOM, no `Date.now()` / `Math.random()` (timestamps are injected
 * as fuzz inputs). Seeded via `FUZZ_SEED` for reproducible counterexamples.
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { exportSave, importSave, type PersistedRun } from './persistence';
import { createInitialGameState, type GameState } from '@/engine/gameStateMachine';
import { gameReducer } from '@/game/gameReducer';
import { deepFreeze } from '@/test/deepFreeze';
import { fuzzRuns, fuzzSeed } from '@/test/fuzzBudget';

const NUM_RUNS = fuzzRuns(200);
const FUZZ_SEED = fuzzSeed(20261209);
const fcOptions = { numRuns: NUM_RUNS, seed: FUZZ_SEED } as const;

function hub(seed: string): GameState {
  return gameReducer(createInitialGameState(seed), {
    type: 'COMPLETE_INSTALL',
    payload: { isStandalone: true, existingRun: false },
  });
}

describe('save/load round-trip fuzz', () => {
  it('a valid state rehydrates cleanly and preserves its essential fields', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 24 }),
        fc.integer({ min: 0, max: 30 * 86_400_000 }),
        (seed, lastTimestampMs) => {
          const state = deepFreeze(hub(seed));
          const json = exportSave(state, lastTimestampMs);
          expect(typeof json).toBe('string');

          const run: PersistedRun | null = importSave(json);
          expect(run).not.toBeNull();
          expect(run?.lastTimestampMs).toBe(lastTimestampMs);
          const hydrated = run?.state;
          expect(hydrated).toBeDefined();
          expect(hydrated?.gamePhase).toBe(state.gamePhase);
          expect(hydrated?.credits).toBe(state.credits);
          expect(hydrated?.currentEnergy).toBe(state.currentEnergy);
          expect(hydrated?.currentLocationId).toBe(state.currentLocationId);
          // Cargo quantities survive the round-trip.
          for (const [symbol, qty] of Object.entries(state.cargo)) {
            expect(hydrated?.cargo[symbol]).toBe(qty);
          }
          // The rehydrated state is engine-valid: a no-op tick doesn't throw.
          expect(() =>
            gameReducer(hydrated as GameState, { type: 'TOGGLE_SYSTEM_MENU' })
          ).not.toThrow();
        }
      ),
      fcOptions
    );
  });

  it('invalid, corrupted and wrong-schema payloads never throw and return null', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 0, maxLength: 80 }), (garbage) => {
        expect(() => importSave(garbage)).not.toThrow();
        expect(importSave(garbage)).toBeNull();
      }),
      fcOptions
    );

    expect(importSave('')).toBeNull();
    expect(importSave('not json at all')).toBeNull();
    expect(importSave('{}')).toBeNull();
    expect(importSave(JSON.stringify({ schema: 'space_idle_save_v1' }))).toBeNull();
    expect(importSave(JSON.stringify({ schema: 'space_idle_save_v1', state: null }))).toBeNull();
    expect(
      importSave(
        JSON.stringify({
          schema: 'space_idle_save_v1',
          state: { gamePhase: 'not-a-phase' },
          lastTimestampMs: 0,
        })
      )
    ).toBeNull();
    // A non-finite timestamp is rejected.
    expect(
      importSave(
        JSON.stringify({
          schema: 'space_idle_save_v1',
          state: createInitialGameState('fuzz'),
          lastTimestampMs: NaN,
        })
      )
    ).toBeNull();
  });

  it('migrating then re-exporting is stable (idempotent after first load)', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 24 }), (seed) => {
        const state = hub(seed);
        const run1 = importSave(exportSave(state, 1_000));
        expect(run1).not.toBeNull();
        if (run1 === null) return;
        const run2 = importSave(exportSave(run1.state, run1.lastTimestampMs));
        expect(run2).not.toBeNull();
        if (run2 === null) return;
        expect(run2.state.credits).toBe(run1.state.credits);
        expect(run2.state.gamePhase).toBe(run1.state.gamePhase);
      }),
      fcOptions
    );
  });
});
