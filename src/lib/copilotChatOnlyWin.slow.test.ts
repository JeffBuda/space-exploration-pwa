/**
 * PR 13 release gate: ten fresh seeds, every action a confirmed chat step, each ending in a
 * CODEX_VICTORY outcome. Slow (ten full games): runs only with RUN_SLOW_TESTS=1 (see vite.config.ts).
 */
import { describe, expect, it } from 'vitest';
import { formatChatLoss, runChatOnlyGame, SEEDS } from '@/test/chatOnlyHarness';

// The wall-clock allowance is generous because ten full games of chat turns are slow;
// the turn budget in runChatOnlyGame is the real constraint.
describe('PR 13 — a complete game won through chat alone', { timeout: 900_000 }, () => {
  it('replays seed 53 to an identical transcript', () => {
    expect(runChatOnlyGame('53').transcript).toBe(runChatOnlyGame('53').transcript);
  });

  it('wins all ten seeds using only StarBot chat', () => {
    const outcomes = SEEDS.map((seed) => runChatOnlyGame(seed));
    for (const outcome of outcomes) {
      if (outcome.won) {
        console.info(
          `CHAT-ONLY WIN seed=${outcome.seed} turns=${outcome.turns} phase=${outcome.finalPhase}`
        );
      } else {
        console.info(formatChatLoss(outcome));
      }
    }
    const lost = outcomes.filter((o) => !o.won);
    expect(lost.map((o) => o.seed)).toEqual([]);
  });
});
