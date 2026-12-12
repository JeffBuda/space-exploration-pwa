import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MINIGAME_DEFS } from '@/minigames';
import { parseMinigameLogExport } from '@/lib/minigameLogExport';
import { checkFixture } from '@/lib/minigameFixtures';

const ROOT = 'src/minigames';

function fixturesOf(folder: string): readonly string[] {
  const dir = join(ROOT, folder, 'fixtures');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => name.endsWith('.json'))
    .map((name) => join(dir, name));
}

const FOLDERS = readdirSync(ROOT, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && fixturesOf(entry.name).length > 0)
  .map((entry) => entry.name);

describe('the fixture corpus: recorded exports replay to the verdicts they recorded', () => {
  it('has a fixture for every game in the list', () => {
    const covered = FOLDERS.flatMap((folder) => fixturesOf(folder)).map((path) => {
      const file = parseMinigameLogExport(readFileSync(path, 'utf8'));
      return file?.game.id;
    });
    expect(Object.keys(MINIGAME_DEFS).sort()).toEqual([...new Set(covered)].sort());
  });

  it.for(FOLDERS.flatMap(fixturesOf))('%s', (path, context) => {
    const file = parseMinigameLogExport(readFileSync(path, 'utf8'));
    expect(file, `${path} is a v1 export`).not.toBeNull();
    if (!file) return;
    const game = Object.values(MINIGAME_DEFS).find((binding) => binding.kind === file.game.id);
    expect(game, `${path} names a game in the list`).toBeDefined();
    if (!game) return;
    const result = checkFixture(file, game);
    if (result.status === 'needs-re-record') context.skip(`needs re-record: ${result.reason}`);
    expect(result).toEqual({ status: 'ok', attempts: file.attempts.length });
  });
});
