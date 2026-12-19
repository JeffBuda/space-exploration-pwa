import { describe, expect, it } from 'vitest';
import {
  assertAccepted,
  assertOnlyDiagnostic,
  assertRejected,
} from '../../../tests/pybot/support/checkAssert';

/**
 * Charter (LANGUAGE.md section 2, PB-133): the top level holds only import, from-import, def and constant
 * assignments; main must exist as the last top-level binding of the name, be a def and take no parameters.
 */

const MAIN = 'def main():\n    return None\n';

describe('the top level holds only constants, imports and defs (PB-133)', () => {
  it.each([
    ['an int', 'N = 1'],
    ['a float', 'N = 1.5'],
    ['a str', 'N = "fe"'],
    ['a negative number', 'N = -3'],
    ['a tuple of constants', 'N = (1, "a", None)'],
    ['a list of constants', 'N = [1, 2]'],
    ['a dict of constants', 'N = {"a": 1}'],
    ['a tuple of names bound to constants', 'A, B = 1, 2'],
  ])('accepts the constant assignment %s', (_label, line) => {
    assertAccepted(`${line}\n${MAIN}`);
  });

  it.each([
    ['an if', 'if True:\n    N = 1'],
    ['a while', 'while False:\n    pass'],
    ['a for', 'for n in []:\n    pass'],
    ['a bare expression', 'print(1)'],
    ['a pass', 'pass'],
    ['a return', 'return 1'],
    ['an augmented assignment', 'N = 1\nN += 1'],
    ['an attribute assignment', 'ship.energy = 1'],
  ])('refuses %s at the top level', (_label, line) => {
    const diagnostic = assertOnlyDiagnostic(`${line}\n${MAIN}`);
    expect(diagnostic.code).toBe('top_level.not_allowed');
  });

  it.each([
    ['a call', 'N = len([1])'],
    ['a host read', 'N = ship.energy'],
    ['a name', 'N = M'],
    ['a list with a host read', 'N = [ship.energy]'],
    ['a negated host read', 'N = -ship.energy'],
  ])('refuses the top-level assignment %s because it is not a constant', (_label, line) => {
    expect(assertOnlyDiagnostic(`${line}\n${MAIN}`).code).toBe('top_level.not_constant');
  });

  it('refuses a top-level dict key that is a float, the same rule as inside a def (PB-136)', () => {
    expect(assertOnlyDiagnostic(`N = {1.5: 1}\n${MAIN}`).code).toBe('dict.key_type');
  });
});

describe('main is the entry point (PB-133)', () => {
  it('accepts a script whose main has no parameters and whose other defs come first', () => {
    assertAccepted(`def helper():\n    return 1\n${MAIN}`);
  });

  it('accepts a script that gives the name main a value before a def of main', () => {
    assertAccepted(`main = 5\n${MAIN}`);
  });

  it('accepts a script with two defs of main when the last one has no parameters', () => {
    assertAccepted(`def main(a):\n    return a\n${MAIN}`);
  });

  it('refuses a script whose last def of main takes a parameter', () => {
    const diagnostic = assertOnlyDiagnostic(`${MAIN}def main(a):\n    return a\n`);
    expect(diagnostic.code).toBe('main.parameters');
    expect(diagnostic.span.line).toBe(3);
  });

  it('refuses a script that assigns main after its def', () => {
    expect(assertOnlyDiagnostic(`${MAIN}main = 5\n`).code).toBe('main.not_def');
  });

  it('refuses a script with no main at all', () => {
    const diagnostics = assertRejected('def helper():\n    return 1\n');
    expect(diagnostics.map((item) => item.code)).toEqual(['main.missing']);
  });

  it('reports the missing main at line 1, column 1, so the player sees it first', () => {
    const diagnostic = assertOnlyDiagnostic('N = 1\n');
    expect({ line: diagnostic.span.line, col: diagnostic.span.col }).toEqual({ line: 1, col: 1 });
  });

  it('accepts a main whose body is only pass', () => {
    assertAccepted('def main():\n    pass\n');
  });
});
