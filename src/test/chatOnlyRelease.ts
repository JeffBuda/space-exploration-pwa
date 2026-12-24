import { expect } from 'vitest';
import { formatChatLoss, runChatOnlyGame, SEEDS } from '@/test/chatOnlyHarness';

/** The release gate plays half the seeds in each of two files, so CI can run the halves in parallel. */
export const FIRST_SEEDS = SEEDS.slice(0, 5);
export const LAST_SEEDS = SEEDS.slice(5);

/** Plays each seed to its end through StarBot chat alone, and expects every one to win. */
export function expectChatOnlyWins(seeds: readonly string[]): void {
  const lost = seeds.map((seed) => runChatOnlyGame(seed)).filter((outcome) => !outcome.won);
  expect(
    lost.map((outcome) => outcome.seed),
    lost.map(formatChatLoss).join('\n')
  ).toEqual([]);
}
