import { describe, expect, it } from 'vitest';
import { assertAccepted } from '../../../tests/pybot/support/checkAssert';
import { runProgram, type RunReport } from './run';

/**
 * Charter S2-6 (SPEC.md section 6): a fault reports its file line and column and a call stack. The stack lists every
 * active call from the outermost to the innermost, each with the line it was at: the line of the call for an outer
 * call, and the line of the fault for the innermost. The fault's own span is the last line.
 * Hostile: a fault three calls deep, an argument-count error at a call site, the 65th frame, and a return that breaks
 * the return contract.
 * Oracle: the lines of the source, counted by hand in each fixture.
 */

function trace(source: string): RunReport {
  return runProgram(assertAccepted(source));
}

function lines(report: RunReport): readonly { readonly name: string; readonly line: number }[] {
  return faultOf(report).trace.map((item) => ({ name: item.name, line: item.span.line }));
}

function faultOf(report: RunReport) {
  expect(report.outcome.status, 'the run should raise').toBe('raised');
  if (report.outcome.status !== 'raised') {
    throw new Error('unreachable: the assertion above failed');
  }
  return report.outcome.error;
}

const chain = [
  'def f(n):', //                  line 1
  '    return 1 // n', //          line 2
  '', //                           line 3
  'def g(n):', //                  line 4
  '    return f(n)', //            line 5
  '', //                           line 6
  'def main():', //                line 7
  '    return g(0)', //           line 8
  '', //
].join('\n');

describe('charter S2-6: a fault lists its call stack from the outermost call to the innermost line', () => {
  it('lists main at the call to g, g at the call to f, and f at the division', () => {
    expect(lines(trace(chain))).toEqual([
      { name: 'main', line: 8 },
      { name: 'g', line: 5 },
      { name: 'f', line: 2 },
    ]);
  });

  it('ends the stack at the same span as the fault, so the innermost line is the fault line', () => {
    const error = faultOf(trace(chain));
    expect(error.trace.at(-1)?.span).toEqual(error.span);
  });

  it('lists only main for a fault in main itself', () => {
    const error = faultOf(trace('def main():\n    return 1 // 0\n'));
    expect(error.trace).toEqual([
      { name: 'main', span: { line: 2, col: 12, endLine: 2, endCol: 18 } },
    ]);
  });

  it('puts an argument-count error on the call line in the caller, where it happens', () => {
    const error = faultOf(trace('def f(n):\n    return n\n\ndef main():\n    return f()\n'));
    expect(error.kind).toBe('TypeError');
    expect(error.trace).toEqual([
      { name: 'main', span: { line: 5, col: 12, endLine: 5, endCol: 15 } },
    ]);
  });

  it('keeps a 64-frame stack for RecursionError, every frame named down', () => {
    const countdown = 'def down(n):\n    if n == 0:\n        return None\n    return down(n - 1)\n';
    const error = faultOf(trace(`${countdown}\ndef main():\n    return down(64)\n`));
    expect(error.kind).toBe('RecursionError');
    expect(error.trace).toHaveLength(64);
    expect(error.trace.map((item) => item.name)).toEqual([
      'main',
      ...Array.from({ length: 63 }, () => 'down'),
    ]);
    expect(error.trace.at(-1)?.span).toEqual(error.span);
  });

  it('gives a return that breaks the contract a stack too, so the host can point at main', () => {
    const error = faultOf(trace('def main():\n    return [1]\n'));
    expect(error.kind).toBe('ReturnTypeError');
    expect(error.trace.at(-1)?.span).toEqual(error.span);
  });

  it.each([
    ['a division by zero', 'def main():\n    return 1 // 0\n'],
    ['an index past the end', 'def main():\n    return [1][3]\n'],
    ['a call into a def that faults', chain],
  ])('gives %s a non-empty stack that ends at the fault', (_name, source) => {
    const error = faultOf(trace(source));
    expect(error.trace.length).toBeGreaterThan(0);
    expect(error.trace.at(-1)?.span).toEqual(error.span);
  });
});
