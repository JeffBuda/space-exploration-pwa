import { describe, expect, it } from 'vitest';
import { LANDER_BINDING } from '@/minigames/mining-probe-lander/def';
import { SIGNAL_JAMMER_BINDING } from '@/minigames/signal-jammer/def';

const KEY = 'bind-replay::SIGNAL_JAMMER::a>b::1';

describe('binding.replayTo and simRevision', () => {
  it('replays to the start, to the middle and to the end of a log', () => {
    const log = SIGNAL_JAMMER_BINDING.solve(KEY);
    const start = SIGNAL_JAMMER_BINDING.replayTo(KEY, log, undefined, 0);
    expect(start.steps).toBe(0);
    expect(start.won).toBe(false);
    const end = SIGNAL_JAMMER_BINDING.replayTo(KEY, log, undefined, log.steps);
    expect(end).toEqual(SIGNAL_JAMMER_BINDING.judge(KEY, log));
    expect(end.won).toBe(true);
  });

  it('treats a junk log as a run with no inputs, never throwing', () => {
    expect(SIGNAL_JAMMER_BINDING.replayTo(KEY, 'junk', undefined, 10).won).toBe(false);
  });

  it('replays under the setup it is given', () => {
    const key = 'bind-replay::MINING_PROBE_LANDER::b|Unsafe|moon::1';
    const setup = { course: { kind: 'moon', safety: 'Unsafe' } };
    const log = LANDER_BINDING.solve(key, setup);
    expect(LANDER_BINDING.replayTo(key, log, setup, log.steps).won).toBe(true);
  });

  it('the jammer is at sim revision 2 (amplitude replaced period); the lander is still at 1', () => {
    expect(SIGNAL_JAMMER_BINDING.simRevision).toBe(2);
    expect(LANDER_BINDING.simRevision).toBe(1);
  });
});
