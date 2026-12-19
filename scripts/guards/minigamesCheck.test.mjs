import { describe, expect, it, vi } from 'vitest';
import { STEPS, runSteps } from './minigamesCheck.mjs';

describe('minigames:check', () => {
  it('runs lint and layering, without the tests (those run in the Engine and UI jobs)', () => {
    expect(STEPS.map(([name]) => name)).toEqual(['eslint', 'depcruise']);
  });

  it('stops at the first failing step', () => {
    const run = vi.fn().mockReturnValueOnce({ status: 0 }).mockReturnValueOnce({ status: 1 });
    expect(runSteps(STEPS, run)).toBe(1);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('passes when every step passes', () => {
    const run = vi.fn().mockReturnValue({ status: 0 });
    expect(runSteps(STEPS, run)).toBe(0);
    expect(run).toHaveBeenCalledTimes(STEPS.length);
  });
});
