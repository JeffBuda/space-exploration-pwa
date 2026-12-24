import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { MINIGAME } from '@/engine/constants';
import { exportSave } from '@/lib/persistence';
import { MINIGAME_DEFS } from '@/minigames';
import { PERF_TESTS } from '@/test/perfBudget';

/** Milliseconds for one key's `solve` plus `judge`; v8 coverage instruments every line, so it gets room. */
const REPLAY_BUDGET_MS = process.env.COVERAGE_RUN ? 250 : 50;
const REPLAY_KEYS = 20;

/**
 * The whole save, with every attempt counter a long game can hold, must stay under this many bytes.
 * Sized for the 14 freighters seeded at universe creation (about 23 KB of records and scripts).
 */
const SAVE_BUDGET_BYTES = 200_000;
/** What the counters alone may add to a save. */
const COUNTERS_BUDGET_BYTES = 24_000;

describe.each(Object.values(MINIGAME_DEFS).map((binding) => [binding.kind, binding] as const))(
  'replay cost of %s',
  (_kind, binding) => {
    it.runIf(PERF_TESTS)(
      `[perf] stays under ${String(REPLAY_BUDGET_MS)} ms per key for solve plus judge`,
      () => {
        const started = performance.now();
        for (let i = 0; i < REPLAY_KEYS; i += 1) {
          const key = `budget::${String(i)}`;
          expect(binding.judge(key, binding.solve(key)).won).toBe(true);
        }
        expect((performance.now() - started) / REPLAY_KEYS).toBeLessThan(REPLAY_BUDGET_MS);
      }
    );
  }
);

describe('save size', () => {
  const base = createInitialGameState('budget-seed');
  const counters = Object.fromEntries(
    Array.from({ length: MINIGAME.MAX_ATTEMPT_COUNTERS }, (_, i) => [
      `MINING_PROBE_LANDER::system-${String(i)}:body-${String(i)}-planet`,
      9,
    ])
  );
  const full = { ...base, minigames: { ...base.minigames, attempts: counters } };

  it('holds the attempt counters of a long game in a small, bounded space', () => {
    const grown = exportSave(full, 0).length - exportSave(base, 0).length;
    expect(grown).toBeLessThan(COUNTERS_BUDGET_BYTES);
  });

  it('stays under the budget for the whole save', () => {
    expect(exportSave(full, 0).length).toBeLessThan(SAVE_BUDGET_BYTES);
  });
});
