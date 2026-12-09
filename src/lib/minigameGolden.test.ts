import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { minigameGolden } from '@/game/minigameGolden';
import { MINIGAME_GOLDEN_HASH } from './minigameGolden';

const SOURCE = 'src/lib/minigameGolden.ts';

describe('minigame golden hash', () => {
  it('is stable across runs', () => {
    expect(minigameGolden()).toBe(minigameGolden());
  });

  it('matches the recorded hash', () => {
    const hash = minigameGolden();
    if (process.env.UPDATE_GOLDEN) {
      const source = readFileSync(SOURCE, 'utf8');
      writeFileSync(
        SOURCE,
        source.replace(/(MINIGAME_GOLDEN_HASH = ')[0-9a-f]+(')/, `$1${hash}$2`)
      );
      return;
    }
    expect(hash).toBe(MINIGAME_GOLDEN_HASH);
  });
});
