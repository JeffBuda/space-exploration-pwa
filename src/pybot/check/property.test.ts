import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { checkSource } from './check';
import { ALWAYS_IN_SCOPE } from './names';

/**
 * Charter (L3, TESTING.md): for any script, Check never throws, is deterministic, reports diagnostics inside the
 * source in order, and accepts a script only when every name it reads resolves. The generators build both
 * accepted and refused scripts, from fragments that mix v1 forms, unsupported forms and reserved names.
 */

const SEED = 20261218;
const RUNS = 300;

const STATEMENT_LINES = [
  'x = 1',
  'x += ship.energy',
  'x = len(ship.cargo)',
  'return x',
  'return None',
  'pass',
  'break',
  'continue',
  'return trade_step("Fe")',
  'return route_cost("Fe")',
  'return lambda: 1',
  'return 1 if x else 2',
  'return x is 1',
  'return {1.5: 2}',
  'return round(1.5, 1)',
  'ship = 1',
  'return warp',
  'return helper()',
  'return eval("1")',
  'return 0xFF',
  'x = (1, 2)[0]',
  'return "\\N{EM DASH}"',
  'return 1 & 2',
  'del x',
  'x = 1; y = 2',
  'return not x',
  'return -1 ** 2',
];

const FRAGMENTS = [
  'def main():',
  'def helper(a):',
  '\n',
  '\n    ',
  '\n        ',
  ' ',
  '(',
  ')',
  '[',
  ']',
  '{',
  '}',
  ':',
  ',',
  '=',
  '==',
  '+',
  '*',
  '.',
  '"s"',
  '1',
  '1.5',
  'True',
  'None',
  'x',
  'ship',
  'trade_step',
  'lambda',
  'if',
  'else',
  'for',
  'in',
  'return',
  'import math',
  'from pybot import *',
  'from math import sqrt',
  '\t',
  'é',
];

const scriptFromLines = fc
  .array(fc.constantFrom(...STATEMENT_LINES), { minLength: 1, maxLength: 6 })
  .map((lines) => `def main():\n${lines.map((line) => `    ${line}`).join('\n')}\n`);

const scriptFromFragments = fc
  .array(fc.constantFrom(...FRAGMENTS), { maxLength: 40 })
  .map((parts) => parts.join(''));

const anyScript = fc.oneof(scriptFromLines, scriptFromFragments);

function lineCount(source: string): number {
  return source.split('\n').length;
}

describe('Check is total, deterministic and ordered (L3)', () => {
  it('never throws, and returns diagnostics only inside the source', () => {
    fc.assert(
      fc.property(anyScript, (source) => {
        const outcome = checkSource(source);
        if (outcome.ok) {
          return;
        }
        for (const item of outcome.diagnostics) {
          expect(item.span.line).toBeGreaterThanOrEqual(1);
          expect(item.span.line).toBeLessThanOrEqual(lineCount(source));
          expect(item.span.col).toBeGreaterThanOrEqual(1);
          expect(item.message.length).toBeGreaterThan(0);
        }
      }),
      { seed: SEED, numRuns: RUNS }
    );
  });

  it('gives the same outcome for the same script', () => {
    fc.assert(
      fc.property(anyScript, (source) => {
        expect(checkSource(source)).toEqual(checkSource(source));
      }),
      { seed: SEED, numRuns: RUNS }
    );
  });

  it('lists diagnostics in source order, and a script is accepted exactly when there are none', () => {
    fc.assert(
      fc.property(anyScript, (source) => {
        const outcome = checkSource(source);
        if (outcome.ok) {
          return;
        }
        expect(outcome.diagnostics.length).toBeGreaterThan(0);
        const ordered = outcome.diagnostics.every((item, index) => {
          const previous = outcome.diagnostics[index - 1];
          return (
            previous === undefined ||
            previous.span.line < item.span.line ||
            (previous.span.line === item.span.line && previous.span.col <= item.span.col)
          );
        });
        expect(ordered).toBe(true);
      }),
      { seed: SEED, numRuns: RUNS }
    );
  });
});

describe('an accepted script reads only names that resolve (LANGUAGE.md section 4)', () => {
  it('every global name of every accepted def is a module name or always in scope', () => {
    fc.assert(
      fc.property(scriptFromLines, (source) => {
        const outcome = checkSource(source);
        if (!outcome.ok) {
          return;
        }
        const bound = new Set(outcome.program.bindings);
        for (const scope of outcome.program.functions) {
          for (const name of scope.globals) {
            expect(bound.has(name) || ALWAYS_IN_SCOPE.includes(name), name).toBe(true);
          }
        }
      }),
      { seed: SEED, numRuns: RUNS }
    );
  });

  it('no def has a name that is both a parameter-or-local and a global', () => {
    fc.assert(
      fc.property(scriptFromLines, (source) => {
        const outcome = checkSource(source);
        if (!outcome.ok) {
          return;
        }
        for (const scope of outcome.program.functions) {
          expect(scope.locals.filter((name) => scope.globals.includes(name))).toEqual([]);
        }
      }),
      { seed: SEED, numRuns: RUNS }
    );
  });
});
