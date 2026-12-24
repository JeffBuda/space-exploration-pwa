/**
 * PR 13 release gate: ten fresh seeds, every action a confirmed chat step, each ending in a
 * CODEX_VICTORY outcome. The first five seeds run here, the rest in
 * `copilotChatOnlyWin.late.slow.test.ts`. Slow: runs only with RUN_SLOW_TESTS=1 (see vite.config.ts).
 */
import { describe, expect, it } from 'vitest';
import { runChatOnlyGame } from '@/test/chatOnlyHarness';
import { expectChatOnlyWins, FIRST_SEEDS } from '@/test/chatOnlyRelease';

// The wall-clock allowance is generous because ten full games of chat turns are slow;
// the turn budget in runChatOnlyGame is the real constraint.
describe('PR 13 — a complete game won through chat alone', { timeout: 900_000 }, () => {
  it('replays seed 53 to an identical transcript', () => {
    expect(runChatOnlyGame('53').transcript).toBe(runChatOnlyGame('53').transcript);
  });

  it('wins the first five seeds using only StarBot chat', () => {
    expectChatOnlyWins(FIRST_SEEDS);
  });
});
