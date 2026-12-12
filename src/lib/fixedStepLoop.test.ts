import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { advanceFixedSteps, type FixedStepClock } from './fixedStepLoop';

const clock: FixedStepClock = { stepMs: 10, maxFrameMs: 100 };

describe('advanceFixedSteps', () => {
  it('buys whole steps and carries the remainder', () => {
    expect(advanceFixedSteps(clock, 0, 25)).toEqual({ steps: 2, carryMs: 5 });
    expect(advanceFixedSteps(clock, 5, 5)).toEqual({ steps: 1, carryMs: 0 });
    expect(advanceFixedSteps(clock, 0, 9)).toEqual({ steps: 0, carryMs: 9 });
  });

  it('clamps a stalled frame instead of catching up', () => {
    expect(advanceFixedSteps(clock, 0, 60_000)).toEqual({ steps: 10, carryMs: 0 });
  });

  it('ignores a clock that went backwards', () => {
    expect(advanceFixedSteps(clock, 3, -50)).toEqual({ steps: 0, carryMs: 3 });
  });

  it('splitting time across frames never changes the step total', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 100 }), { maxLength: 40 }), (frames) => {
        const split = frames.reduce(
          (acc, ms) => {
            const next = advanceFixedSteps(clock, acc.carryMs, ms);
            return { steps: acc.steps + next.steps, carryMs: next.carryMs };
          },
          { steps: 0, carryMs: 0 }
        );
        const total = frames.reduce((sum, ms) => sum + ms, 0);
        expect(split.steps).toBe(Math.floor(total / clock.stepMs));
        expect(split.carryMs).toBeLessThan(clock.stepMs);
      })
    );
  });
});
