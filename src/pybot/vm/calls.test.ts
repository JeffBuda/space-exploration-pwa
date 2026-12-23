import { describe, expect, it } from 'vitest';
import { assertAccepted } from '../../../tests/pybot/support/checkAssert';
import { raisedBy, runAccepted } from '../../../tests/pybot/support/runAssert';
import { runProgram } from './run';
import { intValue, NONE } from './values';

/**
 * Charter (LANGUAGE.md section 4, SPEC.md section 2): a def is called with positional arguments in order; a wrong
 * count is TypeError with CPython's text; a def that ends returns None; recursion is allowed to 64 frames, counting
 * main, and the frame after that is RecursionError; a name a def binds is local for the whole def, so reading it first
 * is UnboundLocalError, while a name it only reads is a global; main takes no arguments and may return only None
 * until commands exist.
 * Hostile: a call past the depth limit, a call of a non-function, a missing argument.
 * Oracle: CPython 3.12 results and messages.
 */

describe('calling a def', () => {
  it('passes positional arguments in order', () => {
    const source = 'def sub(a, b):\n    return a - b\n\ndef main():\n    return sub(5, 2)\n';
    expect(runAccepted(source)).toEqual({ status: 'returned', value: intValue(3) });
  });

  it('returns None when a def ends without a return', () => {
    const source = 'def helper():\n    x = 1\n\ndef main():\n    return helper()\n';
    expect(runAccepted(source)).toEqual({ status: 'returned', value: NONE });
  });

  it('raises TypeError with CPython text when a required argument is missing', () => {
    const source = 'def add(a, b):\n    return a + b\n\ndef main():\n    return add(1)\n';
    expect(raisedBy(source)).toMatchObject({
      kind: 'TypeError',
      message: "add() missing 1 required positional argument: 'b'",
    });
  });

  it('raises TypeError with CPython text when too many arguments are passed', () => {
    const source = 'def add(a, b):\n    return a + b\n\ndef main():\n    return add(1, 2, 3)\n';
    expect(raisedBy(source)).toMatchObject({
      kind: 'TypeError',
      message: 'add() takes 2 positional arguments but 3 were given',
    });
  });

  it('raises TypeError with CPython text when a value that is not a function is called', () => {
    const source = 'def main():\n    value = 1\n    return value()\n';
    expect(raisedBy(source)).toMatchObject({
      kind: 'TypeError',
      message: "'int' object is not callable",
    });
  });

  it('keeps a def shadowing a module name only inside its own frame', () => {
    const source =
      'X = 1\n\ndef shadow():\n    X = 2\n    return X\n\ndef main():\n    return [shadow(), X]\n';
    expect(runAccepted(source)).toEqual({
      status: 'returned',
      value: { type: 'list', items: [intValue(2), intValue(1)] },
    });
  });
});

describe('recursion and the frame limit', () => {
  const countdown = 'def down(n):\n    if n == 0:\n        return 0\n    return down(n - 1)\n';

  it('allows recursion to 64 frames, counting main as the first', () => {
    const source = `${countdown}\ndef main():\n    return down(62)\n`;
    expect(runAccepted(source)).toEqual({ status: 'returned', value: intValue(0) });
  });

  it('raises RecursionError on the frame after the 64th', () => {
    const source = `${countdown}\ndef main():\n    return down(63)\n`;
    expect(raisedBy(source)).toMatchObject({
      kind: 'RecursionError',
      message: 'maximum recursion depth exceeded',
    });
  });
});

describe('names: local or global', () => {
  it('raises UnboundLocalError when a name the def binds is read before it is assigned', () => {
    const source = 'def main():\n    x = x + 1\n    return x\n';
    expect(raisedBy(source)).toMatchObject({
      kind: 'UnboundLocalError',
      message: "cannot access local variable 'x' where it is not associated with a value",
    });
  });

  it('reads a module name from inside a def when the def does not bind it', () => {
    const source = 'LIMIT = 4\n\ndef main():\n    return LIMIT\n';
    expect(runAccepted(source)).toEqual({ status: 'returned', value: intValue(4) });
  });
});

describe('the run contract', () => {
  it('runs the top level once and then calls main with no arguments', () => {
    const source = 'BASE = 3\n\ndef main():\n    return BASE\n';
    expect(runAccepted(source)).toEqual({ status: 'returned', value: intValue(3) });
  });

  it('raises ReturnTypeError when main returns a value that is not None', () => {
    const outcome = runProgram(assertAccepted('def main():\n    return 1\n')).outcome;
    expect(outcome).toMatchObject({
      status: 'raised',
      error: { kind: 'ReturnTypeError', message: 'main() must return a command or None' },
    });
  });
});
