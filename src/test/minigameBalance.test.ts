import { describe, expect, it } from 'vitest';
import { MINIGAME_DEFS } from '@/minigames';
import { balanceRow, balanceTable, randomLog } from './minigameBalance';

const bindings = Object.values(MINIGAME_DEFS);
const KEYS = Array.from({ length: 12 }, (_, i) => `balance::${String(i)}`);

describe('randomLog', () => {
  it.each(bindings.map((binding) => [binding.kind, binding] as const))(
    '%s: a legal, repeatable log inside the input budget',
    (_kind, binding) => {
      const log = randomLog(binding, 'k::1');
      expect(randomLog(binding, 'k::1')).toEqual(log);
      expect(randomLog(binding, 'k::2')).not.toEqual(log);
      expect(log.events.length).toBeLessThanOrEqual(binding.inputBudget.maxEvents);
      const steps = log.events.map((event) => event.step);
      expect(steps).toEqual([...steps].sort((a, b) => a - b));
      for (const { input } of log.events) {
        expect(input).toHaveLength(binding.inputBudget.arity);
      }
    }
  );
});

describe('balanceRow', () => {
  it.each(bindings.map((binding) => [binding.kind, binding] as const))(
    '%s: the oracle wins every key and an idle player wins none',
    (_kind, binding) => {
      const row = balanceRow(binding, KEYS);
      expect(row).toMatchObject({ kind: binding.kind, keys: 12, oracleWins: 12, idleWins: 0 });
      expect(row.randomWins).toBeGreaterThanOrEqual(0);
      expect(row.randomWins).toBeLessThanOrEqual(12);
    }
  );
});

describe('balanceTable', () => {
  it('prints one row per game with percentages', () => {
    const table = balanceTable([
      { kind: 'A_B', keys: 8, oracleWins: 8, idleWins: 0, randomWins: 2 },
    ]);
    expect(table.split('\n')).toEqual([
      '| Game | Keys | Oracle | Idle | Random |',
      '| --- | ---: | ---: | ---: | ---: |',
      '| A_B | 8 | 100.0% | 0.0% | 25.0% |',
    ]);
  });
});
