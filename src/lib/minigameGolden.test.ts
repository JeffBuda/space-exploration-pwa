import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { minigameGoldens } from '@/game/minigameGolden';
import { MINIGAME_DEFS, MINIGAME_GOLDEN_HASHES } from '@/minigames';
import { gameGolden } from './minigameGolden';

const sliceGolden = (kind: string) =>
  `src/minigames/${kind.toLowerCase().split('_').join('-')}/golden.ts`;

/** `UPDATE_GOLDEN=1` writes the hash into the game's own slice; `npm run minigames:sync` runs it. */
function recordGolden(kind: string, hash: string): void {
  const file = sliceGolden(kind);
  const source = readFileSync(file, 'utf8');
  writeFileSync(file, source.replace(/(_GOLDEN_HASH = ')[0-9a-f]+(')/, `$1${hash}$2`));
}

describe('per-game golden hashes', () => {
  it.each(Object.values(MINIGAME_DEFS).map((binding) => [binding.kind, binding] as const))(
    '%s matches the hash recorded in its slice',
    (kind, binding) => {
      const hash = gameGolden(binding);
      if (process.env.UPDATE_GOLDEN) {
        recordGolden(kind, hash);
        return;
      }
      expect(hash).toBe(MINIGAME_GOLDEN_HASHES[kind]);
    }
  );

  it('the probe reports every game under its kind, as the e2e bundle does', () => {
    if (process.env.UPDATE_GOLDEN) return;
    expect(minigameGoldens()).toEqual(MINIGAME_GOLDEN_HASHES);
  });

  it('is stable across runs', () => {
    const [binding] = Object.values(MINIGAME_DEFS);
    expect(gameGolden(binding)).toBe(gameGolden(binding));
  });
});
