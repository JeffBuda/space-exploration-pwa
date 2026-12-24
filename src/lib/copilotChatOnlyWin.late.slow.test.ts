/**
 * PR 13 release gate, second half: the seeds `copilotChatOnlyWin.slow.test.ts` leaves out.
 * Slow (five full games): runs only with RUN_SLOW_TESTS=1 (see vite.config.ts).
 */
import { describe, it } from 'vitest';
import { expectChatOnlyWins, LAST_SEEDS } from '@/test/chatOnlyRelease';

describe('PR 13 — a complete game won through chat alone', { timeout: 900_000 }, () => {
  it('wins the last five seeds using only StarBot chat', () => {
    expectChatOnlyWins(LAST_SEEDS);
  });
});
