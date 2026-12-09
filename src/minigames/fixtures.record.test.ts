import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { MINIGAME_GOLDEN_HASH } from '@/lib/minigameGolden';
import { buildFixture } from '@/lib/minigameFixtures';
import { MINIGAME_DEFS } from '@/minigames';

const kind = process.env.RECORD_FIXTURE;

/** `RECORD_FIXTURE=<KIND> vitest run src/minigames/fixtures.record.test.ts` writes the game's first fixture. */
it.runIf(kind !== undefined)('records a fixture for the game named by RECORD_FIXTURE', () => {
  const game = Object.values(MINIGAME_DEFS).find((binding) => binding.kind === kind);
  if (!game) throw new Error(`no game ${String(kind)} in the list`);
  const dir = join('src/minigames', game.kind.toLowerCase().replace(/_/g, '-'), 'fixtures');
  mkdirSync(dir, { recursive: true });
  const file = buildFixture(
    { ...game, name: game.presentation?.title ?? game.kind },
    MINIGAME_GOLDEN_HASH
  );
  const path = join(dir, 'oracle-and-idle.json');
  writeFileSync(path, `${JSON.stringify(file, null, 2)}\n`);
  expect(existsSync(path)).toBe(true);
});
