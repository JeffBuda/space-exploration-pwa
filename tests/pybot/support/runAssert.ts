import { expect } from 'vitest';
import { evaluateMain, type RunOutcome } from '../../../src/pybot/vm/run';
import { assertAccepted } from './checkAssert';

/** Checks a script that Check must accept, then runs it and returns main's raw value (the run contract is in calls.test). */
export function runAccepted(source: string): RunOutcome {
  return evaluateMain(assertAccepted(source));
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
