import { expect } from 'vitest';
import type { Diagnostic } from '../../../src/pybot/check/diagnostic';
import { checkSource, type CheckedProgram } from '../../../src/pybot/check/check';
import { functionScope, moduleBindings } from '../../../src/pybot/check/scope';
import { parseSource } from '../../../src/pybot/grammar/parse';
import { nth } from './astAssert';

/** The checked program of a script Check accepts; fails the test with every diagnostic otherwise. */
export function assertAccepted(source: string): CheckedProgram {
  const outcome = checkSource(source);
  expect(
    outcome.ok,
    outcome.ok ? '' : outcome.diagnostics.map((item) => item.message).join('\n')
  ).toBe(true);
  if (!outcome.ok) {
    throw new Error('unreachable: the assertion above failed');
  }
  return outcome.program;
}

/**
 * The checked program of a script that no rule refuses except the aliasing rule (LANGUAGE.md section 3, S2-8). The VM
 * still runs what that rule refuses, and its tests must keep proving it, so they use this instead of assertAccepted.
 */
export function assertAcceptedBeyondAliasing(source: string): CheckedProgram {
  const outcome = checkSource(source);
  if (outcome.ok) {
    return outcome.program;
  }
  const others = outcome.diagnostics.filter((item) => !item.code.startsWith('alias.'));
  expect(others.map((item) => item.message)).toEqual([]);
  const parsed = parseSource(source);
  if (!parsed.ok) {
    throw new Error('unreachable: Check parsed this script');
  }
  const body = parsed.module.body;
  return {
    module: parsed.module,
    functions: body.flatMap((statement) =>
      statement.kind === 'FunctionDef' ? [functionScope(statement)] : []
    ),
    bindings: moduleBindings(body),
  };
}

/** Every diagnostic of a script Check rejects; fails the test when the script is accepted. */
export function assertRejected(source: string): readonly Diagnostic[] {
  const outcome = checkSource(source);
  expect(outcome.ok, 'expected Check to reject the script').toBe(false);
  if (outcome.ok) {
    throw new Error('unreachable: the assertion above failed');
  }
  return outcome.diagnostics;
}

/** The only diagnostic of a rejected script; fails the test when there is not exactly one. */
export function assertOnlyDiagnostic(source: string): Diagnostic {
  const diagnostics = assertRejected(source);
  expect(diagnostics, 'expected exactly one diagnostic').toHaveLength(1);
  return nth(diagnostics, 0);
}

/** The 1-based line and column of the first occurrence of `marker` in `source`. */
export function positionOf(source: string, marker: string): { line: number; col: number } {
  const index = source.indexOf(marker);
  expect(index, `marker ${JSON.stringify(marker)} is in the source`).toBeGreaterThanOrEqual(0);
  const before = source.slice(0, index).split('\n');
  return { line: before.length, col: (before[before.length - 1] ?? '').length + 1 };
}
