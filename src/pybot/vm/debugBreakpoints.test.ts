import { describe, expect, it } from 'vitest';
import { assertAccepted } from '../../../tests/pybot/support/checkAssert';
import type { DebugPause, VmOptions } from './debugTypes';
import { runProgramWithOptions } from './run';

const SOURCE = [
  'from pybot.v1.debug import breakpoint',
  'LIMIT = 5',
  'def helper(v):',
  '    out = v + 1',
  '    breakpoint()',
  '    return out',
  '',
  'def main():',
  '    a = 10',
  '    big = "x" * 300',
  '    b = helper(a)',
  '    return None',
  '',
].join('\n');

function run(options: VmOptions): ReturnType<typeof runProgramWithOptions> {
  return runProgramWithOptions(assertAccepted(SOURCE), {
    options: { debugMode: 'ide', ...options },
  });
}

function pauseOf(options: VmOptions): DebugPause {
  const { outcome } = run(options);
  if (outcome.status !== 'paused') throw new Error(`expected a pause, got ${outcome.status}`);
  return outcome.pause;
}

const stopOf = (options: VmOptions): readonly [DebugPause['reason'], number, number] => {
  const pause = pauseOf(options);
  return [pause.reason, pause.line, pause.breakpointsHit];
};

describe('line breakpoints in ide mode', () => {
  it('pauses before a marked line inside a def, counting the hit', () => {
    expect(stopOf({ breakLines: [11] })).toEqual(['line', 11, 1]);
    expect(pauseOf({ breakLines: [11] }).frames.map((frame) => frame.name)).toEqual(['main']);
  });

  it('passes the stops one by one as skipBreakpoints grows, then runs to the end', () => {
    const lines = [11, 5];
    expect(stopOf({ breakLines: lines, skipBreakpoints: 0 })).toEqual(['line', 11, 1]);
    expect(stopOf({ breakLines: lines, skipBreakpoints: 1 })).toEqual(['line', 5, 2]);
    expect(stopOf({ breakLines: lines, skipBreakpoints: 2 })).toEqual(['breakpoint', 5, 3]);
    expect(run({ breakLines: lines, skipBreakpoints: 3 }).outcome.status).toBe('returned');
  });

  it('ignores marked lines at module level and every marked line in noop mode', () => {
    expect(stopOf({ breakLines: [2, 3] })).toEqual(['breakpoint', 5, 1]);
    const noop = runProgramWithOptions(assertAccepted(SOURCE), {
      options: { debugMode: 'noop', breakLines: [11] },
    });
    expect(noop.outcome.status).toBe('returned');
  });

  it('counts a marked line that a step stops on, so the next resume does not stop there again', () => {
    const stepOptions: VmOptions = { breakLines: [11], stepMode: 'step_into', stopAfterSteps: 2 };
    expect(stopOf(stepOptions)).toEqual(['line', 11, 1]);
    expect(stopOf({ ...stepOptions, skipBreakpoints: 1 })).toEqual(['step', 11, 1]);
  });

  it('records the pause position the debugger needs to resume from it', () => {
    const pause = pauseOf({ breakLines: [11] });
    expect(pause.stepCount).toBe(2);
    expect(pause.breakpointsHit).toBe(1);
  });
});

describe('what a pause captures of the module', () => {
  it('lists module-level data, and leaves out defs and imported names', () => {
    const globals = pauseOf({ breakLines: [11] }).globals;
    expect(globals).toEqual([{ name: 'LIMIT', typeName: 'int', repr: '5' }]);
  });

  it('cuts a long local to 200 characters and a marker', () => {
    const main = pauseOf({ breakLines: [11] }).frames.at(0);
    const big = main?.locals.find((entry) => entry.name === 'big');
    expect(big?.repr).toHaveLength(203);
    expect(big?.repr.endsWith('...')).toBe(true);
  });
});
