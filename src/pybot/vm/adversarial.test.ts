import { describe, expect, it } from 'vitest';
import { checkSource } from '../check/check';
import { assertAccepted, assertOnlyDiagnostic } from '../../../tests/pybot/support/checkAssert';
import { runProgram } from './run';

/**
 * Charter S2-6 (SAFETY.md, "Adversarial corpus"): every runtime row of the corpus has one exact fault and line, and
 * every row Check refuses is refused with its named code before any run. Parser bombs are covered by the S1 suites
 * (grammar/adversarial.test.ts and check/adversarial.test.ts) and are not repeated here.
 * Hostile: each row is the corpus program itself, run through the real Check and VM, with no mocks.
 * Oracle: the fault each row names in SAFETY.md, or the fault PyBot gives today where a later story owns the row.
 */

interface FaultRow {
  readonly name: string;
  readonly source: string;
  readonly kind: string;
  readonly line: number;
}

function statusOf(source: string) {
  const outcome = runProgram(assertAccepted(source));
  expect(outcome.outcome.status, 'the row should raise').toBe('raised');
  if (outcome.outcome.status !== 'raised') {
    throw new Error('unreachable: the assertion above failed');
  }
  return {
    kind: outcome.outcome.error.kind,
    line: outcome.outcome.error.span.line,
  };
}

const inMain = (body: string) => `def main():\n${body}\n`;
const withState = (imports: string, body: string) =>
  `from pybot.state import ${imports}\ndef main():\n${body}\n`;

const LOOPS_AND_SIZE: readonly FaultRow[] = [
  {
    name: 'while True: pass',
    source: inMain('    while True:\n        pass\n    return None'),
    kind: 'BudgetExceeded',
    line: 3,
  },
  { name: '[0] * 10**9', source: inMain('    return [0] * 10**9'), kind: 'MemoryLimit', line: 2 },
  { name: '"x" * 2**40', source: inMain('    return "x" * 2**40'), kind: 'MemoryLimit', line: 2 },
  {
    name: 'a 70,000-character string',
    source: inMain('    return "x" * 70000'),
    kind: 'MemoryLimit',
    line: 2,
  },
  {
    name: 'two 40,000-character strings joined',
    source: inMain('    return "x" * 40000 + "x" * 40000'),
    kind: 'MemoryLimit',
    line: 2,
  },
];

const NUMBERS: readonly FaultRow[] = [
  { name: '2**53', source: inMain('    return 2**53'), kind: 'OverflowError', line: 2 },
  { name: '-(2**53)', source: inMain('    return -(2**53)'), kind: 'OverflowError', line: 2 },
  { name: '10**400', source: inMain('    return 10**400'), kind: 'OverflowError', line: 2 },
  { name: '1/0', source: inMain('    return 1/0'), kind: 'ZeroDivisionError', line: 2 },
  { name: '0.0 ** -1', source: inMain('    return 0.0 ** -1'), kind: 'NotYetSupported', line: 2 },
  {
    name: 'int(float("nan"))',
    source: inMain('    return int(float("nan"))'),
    kind: 'ValueError',
    line: 2,
  },
];

const HOST_AND_PROTOTYPE: readonly FaultRow[] = [
  {
    name: 'd["constructor"] on a dict without it',
    source: inMain('    d = {"a": 1}\n    return d["constructor"]'),
    kind: 'KeyError',
    line: 3,
  },
  {
    name: 'd["__proto__"] on a dict without it',
    source: inMain('    d = {"a": 1}\n    return d["__proto__"]'),
    kind: 'KeyError',
    line: 3,
  },
  {
    name: '{}.__class__',
    source: inMain('    return {}.__class__'),
    kind: 'AttributeError',
    line: 2,
  },
  {
    name: '{}.__proto__',
    source: inMain('    return {}.__proto__'),
    kind: 'AttributeError',
    line: 2,
  },
  {
    name: '"x".__proto__',
    source: inMain('    return "x".__proto__'),
    kind: 'AttributeError',
    line: 2,
  },
  {
    name: '{}.constructor',
    source: inMain('    return {}.constructor'),
    kind: 'AttributeError',
    line: 2,
  },
  {
    name: '{}.toString',
    source: inMain('    return {}.toString'),
    kind: 'AttributeError',
    line: 2,
  },
  {
    name: 'ship.__class__ (host not bound until S3-1)',
    source: withState('ship', '    return ship.__class__'),
    kind: 'NameError',
    line: 3,
  },
];

const COMMAND_ABUSE: readonly FaultRow[] = [
  { name: 'return a list', source: inMain('    return [1]'), kind: 'ReturnTypeError', line: 1 },
  { name: 'return a string', source: inMain('    return "x"'), kind: 'ReturnTypeError', line: 1 },
  { name: 'return a float', source: inMain('    return 1.5'), kind: 'ReturnTypeError', line: 1 },
];

const MEMORY_ROWS: readonly FaultRow[] = [
  {
    name: 'a tuple into memory',
    source: withState('memory', '    memory["t"] = (1, 2)'),
    kind: 'MemoryTypeError',
    line: 3,
  },
  {
    name: 'a function into memory',
    source: withState('memory', '    memory["f"] = main'),
    kind: 'MemoryTypeError',
    line: 3,
  },
  {
    name: 'NaN (infinity minus infinity) into memory',
    source: withState('memory', '    memory["n"] = 1e308 * 10 - 1e308 * 10'),
    kind: 'MemoryTypeError',
    line: 3,
  },
  {
    name: 'an int key into memory',
    source: withState('memory', '    memory[1] = 2'),
    kind: 'MemoryTypeError',
    line: 3,
  },
  {
    name: 'two 40,000-character strings into memory',
    source: withState('memory', '    memory["a"] = "x" * 40000\n    memory["b"] = "x" * 40000'),
    kind: 'MemoryLimit',
    line: 4,
  },
];

const RUNTIME_ROWS: readonly FaultRow[] = [
  ...LOOPS_AND_SIZE,
  ...NUMBERS,
  ...HOST_AND_PROTOTYPE,
  ...COMMAND_ABUSE,
  ...MEMORY_ROWS,
];

describe('charter S2-6: every runtime row of the adversarial corpus faults with its exact kind and line', () => {
  it.each(RUNTIME_ROWS)('$name raises $kind on line $line', ({ source, kind, line }) => {
    expect(statusOf(source)).toEqual({ kind, line });
  });

  it('recurses to 64 frames, and raises RecursionError on the 65th, the corpus "recursion past 64" row', () => {
    const countdown = 'def down(n):\n    if n == 0:\n        return None\n    return down(n - 1)\n';
    const callDown = (count: number) => `${countdown}\ndef main():\n    return down(${count})\n`;
    expect(runProgram(assertAccepted(callDown(62))).outcome.status).toBe('returned');
    expect(statusOf(callDown(63))).toEqual({
      kind: 'RecursionError',
      line: 4,
    });
  });

  it('keeps a fault from a nested call on the line where the division happens', () => {
    expect(statusOf('def f(n):\n    return 1 // n\n\ndef main():\n    return f(0)\n')).toEqual({
      kind: 'ZeroDivisionError',
      line: 2,
    });
  });
});

describe('charter S2-6: rows Check refuses are refused by name, before any run', () => {
  const refusals: readonly (readonly [string, string, string])[] = [
    ['getattr', withState('ship', '    return getattr(ship, "energy")'), 'name.unavailable'],
    ['eval', inMain('    return eval("1")'), 'name.unavailable'],
    ['__import__("os")', inMain('    return __import__("os")'), 'name.unavailable'],
    ['a dict comprehension', inMain('    return {x: x for x in [1]}'), 'unsupported.comprehension'],
    ['assigning the host name memory', inMain('    memory = {}\n    return None'), 'name.reserved'],
  ];

  it.each(refusals)('%s is refused as %s', (_name, source, code) => {
    expect(assertOnlyDiagnostic(source).code).toBe(code);
  });

  it('accepts a script that only reads the imported host name memory', () => {
    expect(checkSource(withState('memory', '    return len(memory)')).ok).toBe(true);
  });
});
