import { describe, expect, it } from 'vitest';
import {
  assertAccepted,
  assertOnlyDiagnostic,
  assertRejected,
} from '../../../tests/pybot/support/checkAssert';
import { checkSource } from './check';
import { describeDiagnostic } from './diagnostic';

/**
 * Charter (PB-042, PB-040): checkSource returns either a checked program or diagnostics, never throws, and reports
 * diagnostics in source order. A parse error is reported alone, as CPython reports one SyntaxError, because the
 * tree after it is not trustworthy. Every diagnostic says where it is in plain English.
 */

describe('the outcome of checkSource', () => {
  it('returns the module, the def scopes and the module names for an accepted script', () => {
    const program = assertAccepted('LIMIT = 5\ndef main():\n    return LIMIT\n');
    expect(program.module.kind).toBe('Module');
    expect(program.functions.map((scope) => scope.name)).toEqual(['main']);
    expect(program.bindings).toEqual(['LIMIT', 'main']);
  });

  it('returns diagnostics and no program for a rejected script', () => {
    const outcome = checkSource('def main():\n    return f"hello"\n');
    expect(outcome.ok).toBe(false);
    expect('program' in outcome).toBe(false);
  });

  it('reports a parse error alone, even when the rest of the script has other problems', () => {
    const diagnostics = assertRejected('def main():\n    return f"hello"\n    x = = 2\n');
    expect(diagnostics.map((item) => item.code)).toEqual(['syntax']);
  });

  it('reports every outermost unsupported construct, in source order', () => {
    const diagnostics = assertRejected(
      'def main():\n    f = f"a"\n    g = 0xFF\n    return {y: y for y in []}\n'
    );
    expect(diagnostics.map((item) => item.code)).toEqual([
      'unsupported.f_string',
      'unsupported.hex_number',
      'unsupported.comprehension',
    ]);
    const positions = diagnostics.map((item) => [item.span.line, item.span.col]);
    expect(positions).toEqual([...positions].sort((a, b) => a[0] - b[0] || a[1] - b[1]));
  });

  it('does not report the constructs inside an unsupported one, so the player sees one problem', () => {
    const diagnostics = assertRejected('def main():\n    return (0xFF for y in [])\n');
    expect(diagnostics.map((item) => item.code)).toEqual(['unsupported.comprehension']);
  });

  it('is deterministic: the same script gives the same outcome twice', () => {
    const source = 'def main():\n    return f"hello"\nLIMIT = ship.energy\n';
    expect(checkSource(source)).toEqual(checkSource(source));
  });
});

describe('describeDiagnostic puts the line and column in front of the message (PB-042)', () => {
  it('formats one diagnostic as a sentence with its position', () => {
    const first = assertOnlyDiagnostic('def main():\n    return f"hello"\n');
    expect(describeDiagnostic(first)).toBe(
      'Line 2, column 12: f-strings are not supported yet in PyBot v1.'
    );
  });
});
