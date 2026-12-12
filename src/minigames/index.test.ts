import { describe, expect, it } from 'vitest';
import { describeMinigameContract } from '@/test/minigameContract';
import { MINIGAME_DEFS } from '@/minigames';

const bindings = Object.values(MINIGAME_DEFS);

bindings.forEach(describeMinigameContract);

describe('minigame registry', () => {
  it('keys every binding by its own kind, all played on the shared MINIGAME phase', () => {
    for (const [kind, binding] of Object.entries(MINIGAME_DEFS)) expect(binding.kind).toBe(kind);
    expect(new Set(bindings.map((binding) => binding.phase))).toEqual(new Set(['MINIGAME']));
  });
});
