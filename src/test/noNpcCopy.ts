import { expect } from 'vitest';

/** Player-facing text says Hacked Bots, Freighter Bots or Captured Hulls, never the word NPC. */
const NPC_WORD = /\bnpc\b/i;

export function expectNoNpcWord(text: string | null | undefined): void {
  expect(text ?? '').not.toMatch(NPC_WORD);
}
