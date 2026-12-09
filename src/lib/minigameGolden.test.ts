import { describe, expect, it } from 'vitest';
import { minigameGolden } from '@/game/minigameGolden';
import { MINIGAME_GOLDEN_HASH } from './minigameGolden';

describe('minigame golden hash', () => {
  it('is stable across runs', () => {
    expect(minigameGolden()).toBe(minigameGolden());
  });

  it('matches the recorded hash', () => {
    expect(minigameGolden()).toBe(MINIGAME_GOLDEN_HASH);
  });
});
