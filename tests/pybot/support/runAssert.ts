import { expect } from 'vitest';
import { evaluateMain, type RunOutcome } from '../../../src/pybot/vm/run';
import type { Value } from '../../../src/pybot/vm/values';
import { assertAcceptedBeyondAliasing } from './checkAssert';

/**
 * Checks a script that Check must accept, then runs it and returns main's raw value (the run contract is in calls.test).
 * A script that only the aliasing rule refuses still runs, because these tests are about the VM, not about Check.
 */
export function runAccepted(source: string): RunOutcome {
  return evaluateMain(assertAcceptedBeyondAliasing(source));
}

/** The fault a script raises. Fails the test when the script returns instead. */
export function raisedBy(source: string): {
  readonly kind: string;
  readonly message: string;
  readonly line: number;
  readonly col: number;
} {
  const outcome = runAccepted(source);
  expect(outcome.status, 'expected the script to raise').toBe('raised');
  if (outcome.status !== 'raised') {
    throw new Error('unreachable: the assertion above failed');
  }
  return {
    kind: outcome.error.kind,
    message: outcome.error.message,
    line: outcome.error.span.line,
    col: outcome.error.span.col,
  };
}

/** The value of one expression, run as `return <expression>` inside main. Fails the test when the script raises. */
export function evaluates(expression: string): Value {
  const outcome = runAccepted(`def main():\n    return ${expression}\n`);
  expect(outcome.status, outcome.status === 'raised' ? outcome.error.message : '').toBe('returned');
  if (outcome.status !== 'returned') {
    throw new Error('unreachable: the assertion above failed');
  }
  return outcome.value;
}

/** The fault one expression raises, run as `return <expression>` inside main. */
export function faultOf(expression: string): ReturnType<typeof raisedBy> {
  return raisedBy(`def main():\n    return ${expression}\n`);
}
