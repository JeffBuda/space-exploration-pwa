import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import {
  INITIAL_PYBOT_SLICE,
  PYBOT_MEMORY_MAX_BYTES,
  PYBOT_SOURCE_MAX_BYTES,
} from '@/engine/gameStateMachine.pybot';
import type { GameState } from '@/engine/gameStateMachine.types';
import { exportSave, importSave } from '@/lib/persistence';
import { withPybotDefaults } from '@/lib/pybotSave';

const SEED = 'pybot-save-seed';

describe('S8-1: PyBot save migration and fuzzed resilience', () => {
  it('loads pre-Phase-8 saves without a pybot field unchanged and defaults pybot to IDLE', () => {
    const fresh = createInitialGameState(SEED);
    const { pybot: _drop, ...legacyState } = fresh;
    const legacyJson = JSON.stringify({
      schema: 'space_idle_save_v1',
      state: legacyState,
      lastTimestampMs: 123456,
      exportedAt: 123456,
    });
    const restored = importSave(legacyJson);
    expect(restored).not.toBeNull();
    expect(restored?.state.pybot).toEqual(INITIAL_PYBOT_SLICE);
    expect(restored?.state.originalSeed).toBe(fresh.originalSeed);
    expect(restored?.state.credits).toBe(fresh.credits);
  });

  it('round-trips a valid ACTIVE PyBot slice with memory and counters intact', () => {
    const base = createInitialGameState(SEED);
    const withPyBot: GameState = {
      ...base,
      pybot: {
        ...INITIAL_PYBOT_SLICE,
        mode: 'ACTIVE',
        scriptId: 'miner-1',
        scriptName: 'Iron Miner',
        source: 'def main():\n    return None\n',
        memory: { target: 'Fe', count: 4 },
        counters: { runs: 12, commandsSent: 3 },
      },
    };
    const json = exportSave(withPyBot, 5000);
    const restored = importSave(json);
    expect(restored?.state.pybot).toEqual(withPyBot.pybot);
  });

  it('backfills lastVerifiedSnapshot: "" for legacy valid pybot slices missing that field', () => {
    const base = createInitialGameState(SEED);
    const { lastVerifiedSnapshot: _drop, ...legacyPybot } = {
      ...INITIAL_PYBOT_SLICE,
      mode: 'PAUSED' as const,
      scriptId: 'legacy-1',
      scriptName: 'Legacy Scout',
      source: 'def main():\n    return None\n',
    };
    expect(_drop).toBe('');
    const migrated = withPybotDefaults({ ...base, pybot: legacyPybot }) as GameState;
    expect(migrated.pybot.mode).toBe('PAUSED');
    expect(migrated.pybot.scriptId).toBe('legacy-1');
    expect(migrated.pybot.lastVerifiedSnapshot).toBe('');
  });

  it('resets corrupted, oversized, or fuzzed pybot slices safely to IDLE without crashing', () => {
    const base = createInitialGameState(SEED);
    const hostileSlices: unknown[] = [
      null,
      42,
      'broken',
      [],
      { mode: 'HACKED' },
      { ...INITIAL_PYBOT_SLICE, source: 'x'.repeat(PYBOT_SOURCE_MAX_BYTES + 5) },
      { ...INITIAL_PYBOT_SLICE, memory: { blob: 'a'.repeat(PYBOT_MEMORY_MAX_BYTES + 5) } },
      { ...INITIAL_PYBOT_SLICE, languageVersion: 0 },
      { ...INITIAL_PYBOT_SLICE, rng: { words: [1, 2, 3], index: 0 } },
      { ...INITIAL_PYBOT_SLICE, counters: { runs: -1, commandsSent: 0 } },
    ];
    for (const bad of hostileSlices) {
      const migrated = withPybotDefaults({ ...base, pybot: bad }) as GameState;
      expect(migrated.pybot).toEqual(INITIAL_PYBOT_SLICE);
    }

    fc.assert(
      fc.property(fc.anything(), (fuzzedPybot) => {
        const migrated = withPybotDefaults({ ...base, pybot: fuzzedPybot }) as GameState;
        expect(migrated.pybot).toBeDefined();
        expect(['IDLE', 'ACTIVE', 'PAUSED', 'FAULT', 'ENDED']).toContain(migrated.pybot.mode);
      }),
      { numRuns: 100 }
    );
  });
});
