import { appendFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MINIGAME_DEFS } from '@/minigames';
import { balanceRow, balanceTable } from '@/test/minigameBalance';

const SOAK_KEYS = 1000;
const keys = Array.from({ length: SOAK_KEYS }, (_, i) => `soak::${String(i)}`);

/** `npm run minigames:soak` (the nightly job) switches this on; an ordinary test run skips it. */
describe.runIf(process.env.MINIGAME_SOAK)('nightly solvability soak', () => {
  const rows = Object.values(MINIGAME_DEFS).map((binding) => balanceRow(binding, keys));

  it.for(rows)('the oracle wins all $keys keys of $kind', (row) => {
    expect(row.oracleWins).toBe(row.keys);
  });

  it('writes the balance table to the job summary', () => {
    const table = balanceTable(rows);
    if (process.env.GITHUB_STEP_SUMMARY) {
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Minigame balance\n\n${table}\n`);
    }
    expect(table).toContain('| Game |');
  });
});
