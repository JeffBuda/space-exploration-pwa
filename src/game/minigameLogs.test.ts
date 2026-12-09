import { describe, expect, it } from 'vitest';
import { MINIGAME_DEFS } from '@/minigames';
import { parseMinigameLogExport, type StoredAttempt } from '@/lib/minigameLogExport';
import type { MinigameLogStore } from '@/lib/minigameLogStore';
import { FREE_FALL_LOG } from '@/test/lander';
import { createMinigameLogSink, prepareMinigameLogExport } from './minigameLogs';

const DEVICE = {
  userAgent: 'test',
  viewport: [390, 844] as const,
  dpr: 3,
  standalone: false,
  reducedMotion: false,
};

function memoryStore(): MinigameLogStore & { rows: Record<string, StoredAttempt[]> } {
  const rows: Record<string, StoredAttempt[]> = {};
  return {
    rows,
    append: (kind, attempt) => {
      rows[kind] = [...(rows[kind] ?? []), attempt];
      return Promise.resolve();
    },
    read: (kind) => Promise.resolve(rows[kind] ?? []),
    clear: (kind) => {
      rows[kind] = [];
      return Promise.resolve();
    },
  };
}

const LANDER_KEY = 'seed::MINING_PROBE_LANDER::b|Unsafe|moon::1';
const LANDER_SETUP = { course: { kind: 'moon', safety: 'Unsafe' } };

describe('the minigame log sink', () => {
  it('files a finished attempt under its game, with the mode and the time', async () => {
    const store = memoryStore();
    createMinigameLogSink(store, 'PRACTICE', () => 'T0').record({
      kind: 'MINING_PROBE_LANDER',
      key: LANDER_KEY,
      params: { gravityPercent: 100 },
      course: LANDER_SETUP.course,
      log: FREE_FALL_LOG,
    });
    await Promise.resolve();
    expect(store.rows.MINING_PROBE_LANDER).toEqual([
      {
        at: 'T0',
        key: LANDER_KEY,
        mode: 'PRACTICE',
        params: { gravityPercent: 100 },
        course: LANDER_SETUP.course,
        log: FREE_FALL_LOG,
      },
    ]);
  });

  it('drops an attempt when the store fails, never throwing into the game', async () => {
    const failing: MinigameLogStore = {
      append: () => Promise.reject(new Error('quota')),
      read: () => Promise.resolve([]),
      clear: () => Promise.resolve(),
    };
    expect(() => {
      createMinigameLogSink(failing, 'LIVE').record({
        kind: 'SIGNAL_JAMMER',
        key: 'k',
        params: {},
        course: undefined,
        log: { steps: 1, events: [] },
      });
    }).not.toThrow();
    await Promise.resolve();
  });
});

describe('the export round trip (G-18)', () => {
  it('exports, parses and re-judges every attempt to the verdict it recorded', async () => {
    const store = memoryStore();
    const lander = MINIGAME_DEFS.MINING_PROBE_LANDER;
    const sink = createMinigameLogSink(store, 'LIVE', () => '2026-12-08T14:32:00.000Z');
    const defaults = lander.defaultParams;
    sink.record({
      kind: 'MINING_PROBE_LANDER',
      key: LANDER_KEY,
      params: defaults,
      course: LANDER_SETUP.course,
      log: FREE_FALL_LOG,
    });
    sink.record({
      kind: 'MINING_PROBE_LANDER',
      key: LANDER_KEY,
      params: defaults,
      course: LANDER_SETUP.course,
      log: lander.solve(LANDER_KEY, { params: defaults, ...LANDER_SETUP }),
    });
    await Promise.resolve();

    const file = await prepareMinigameLogExport('MINING_PROBE_LANDER', {}, store, () => DEVICE);
    expect(file.name).toMatch(/^minigame-mining-probe-lander-\d{8}-\d{4}\.json$/);
    const parsed = parseMinigameLogExport(await file.text());
    expect(parsed?.game).toEqual({
      id: 'MINING_PROBE_LANDER',
      name: 'Mining Probe Lander',
      simRevision: MINIGAME_DEFS.MINING_PROBE_LANDER.simRevision,
    });
    expect(parsed?.attempts.map((a) => a.verdict.won)).toEqual([false, true]);
    for (const recorded of parsed?.attempts ?? []) {
      const again = lander.judge(recorded.key, recorded.log, {
        params: recorded.params,
        course: recorded.course,
      });
      expect({ won: again.won, finalMode: again.finalMode }).toEqual(recorded.verdict);
      expect(again.steps).toBe(recorded.steps);
    }
  });

  it('labels the tuning in the export', async () => {
    const file = await prepareMinigameLogExport(
      'SIGNAL_JAMMER',
      { SIGNAL_JAMMER: { tolerancePercent: 25 } },
      memoryStore(),
      () => DEVICE
    );
    const parsed = parseMinigameLogExport(await file.text());
    expect(parsed?.tuning.overrides).toEqual({ tolerancePercent: 25 });
    expect(parsed?.tuning.tuned).toBe(true);
    expect(parsed?.attempts).toEqual([]);
  });
});
