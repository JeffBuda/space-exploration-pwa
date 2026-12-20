import { describe, expect, it } from 'vitest';
import { classify, isFailure } from './compare.mjs';

const returned = (value, printed = '') => ({ status: 'returned', value, printed, error: null });
const raised = (type, line, printed = '') => ({
  status: 'raised',
  value: null,
  printed,
  error: { type, line },
});
const int = (value) => ({ type: 'int', value: String(value) });
const float = (value) => ({ type: 'float', value });
const refused = { status: 'refused', printed: '', error: null, message: 'refused', line: 2 };

describe('classify: a returned value must match CPython exactly (PB-040)', () => {
  it('matches equal ints and their printed text', () => {
    expect(classify(returned(int(3), 'x\n'), returned(int(3), 'x\n')).kind).toBe('match');
  });

  it('flags an int that differs', () => {
    expect(classify(returned(int(3)), returned(int(4))).kind).toBe('mismatch');
  });

  it('flags an int where CPython returns the float with the same number (the type tag matters)', () => {
    expect(classify(returned(float('2.0')), returned(int(2))).kind).toBe('mismatch');
  });

  it('matches NaN with NaN', () => {
    expect(classify(returned(float('nan')), returned(float('nan'))).kind).toBe('match');
  });

  it('flags negative zero against positive zero', () => {
    expect(classify(returned(float('-0.0')), returned(float('0.0'))).kind).toBe('mismatch');
  });

  it('flags a list whose items are in another order', () => {
    const list = (items) => ({ type: 'list', items });
    expect(classify(returned(list([int(1), int(2)])), returned(list([int(2), int(1)]))).kind).toBe(
      'mismatch'
    );
  });

  it('flags a dict whose insertion order differs', () => {
    const dict = (items) => ({ type: 'dict', items });
    const pair = (key, value) => [{ type: 'str', value: key }, int(value)];
    expect(
      classify(
        returned(dict([pair('a', 1), pair('b', 2)])),
        returned(dict([pair('b', 2), pair('a', 1)]))
      ).kind
    ).toBe('mismatch');
  });

  it('flags printed text that differs even when the value matches', () => {
    expect(classify(returned(int(3), 'a\n'), returned(int(3), 'b\n')).kind).toBe('mismatch');
  });
});

describe('classify: a raised error must match CPython in type and line (PB-040)', () => {
  it('matches the same error type on the same line', () => {
    expect(classify(raised('ZeroDivisionError', 3), raised('ZeroDivisionError', 3)).kind).toBe(
      'match'
    );
  });

  it('flags a different error type', () => {
    expect(classify(raised('ZeroDivisionError', 3), raised('TypeError', 3)).kind).toBe('mismatch');
  });

  it('flags the same error type on a different line', () => {
    expect(classify(raised('IndexError', 3), raised('IndexError', 4)).kind).toBe('mismatch');
  });

  it('flags a fault where CPython returns a value', () => {
    expect(classify(returned(int(3)), raised('TypeError', 3)).kind).toBe('mismatch');
  });

  it('flags a value where CPython raises', () => {
    expect(classify(raised('TypeError', 3), returned(int(3))).kind).toBe('mismatch');
  });
});

describe('classify: the console keeps 20 lines of 200 characters per run (LANGUAGE.md section 5, PB-142)', () => {
  const printedLines = (count, text = 'x') =>
    Array.from({ length: count }, (_, index) => `${text}${index}`)
      .map((line) => `${line}\n`)
      .join('');

  it('treats a printed line past the twentieth as dropped, as PyBot does', () => {
    const cpython = returned(int(3), printedLines(25));
    const pybot = returned(int(3), printedLines(20));
    expect(classify(cpython, pybot).kind).toBe('match');
  });

  it('cuts a printed line to 200 characters', () => {
    const long = 'y'.repeat(210);
    expect(
      classify(returned(int(3), `${long}\n`), returned(int(3), `${'y'.repeat(200)}\n`)).kind
    ).toBe('match');
  });

  it('still flags a printed line that differs inside the first twenty', () => {
    expect(
      classify(returned(int(3), printedLines(3)), returned(int(3), printedLines(2))).kind
    ).toBe('mismatch');
  });
});

describe('classify: resource faults are permitted, not differences (PB-053, PB-045, PB-127)', () => {
  it.each(['BudgetExceeded', 'AllocationLimit', 'MemoryLimit', 'OverflowError', 'RecursionError'])(
    'treats a VM %s as permitted when CPython returns',
    (kind) => {
      expect(classify(returned(int(3)), raised(kind, 2)).kind).toBe('permitted');
    }
  );

  it('does not excuse a refusal the generator must never reach (NotYetSupported)', () => {
    expect(classify(returned(int(3)), raised('NotYetSupported', 2)).kind).toBe('mismatch');
  });
});

describe('classify: a refusal of a valid program is a failure, a CPython syntax error is a generator bug', () => {
  it('reports a program Check refuses but CPython runs', () => {
    expect(classify(returned(int(3)), refused).kind).toBe('refused');
  });

  it('reports a program CPython does not finish as a generator error, never as a difference', () => {
    expect(
      classify({ status: 'timeout', value: null, printed: '', error: null }, returned(int(3))).kind
    ).toBe('generator');
  });

  it('reports a program CPython cannot parse as a generator error', () => {
    expect(classify(raised('SyntaxError', 2), refused).kind).toBe('generator');
  });

  it('marks refused, generator and mismatch as failures, and nothing else', () => {
    expect(['refused', 'generator', 'mismatch'].every(isFailure)).toBe(true);
    expect(['match', 'permitted'].some(isFailure)).toBe(false);
  });
});

describe('classify: an aliasing refusal is not a failure, and says whether the VM would have been wrong (S2-8, PB-126)', () => {
  const aliasing = (ran) => ({
    status: 'aliasing',
    value: null,
    printed: '',
    error: null,
    code: 'alias.shared',
    message: 'shared',
    line: 3,
    ran,
  });

  it('calls it aliasing when the VM, run anyway, answers differently from CPython', () => {
    const verdict = classify(returned(int(3)), aliasing(returned(int(4))));
    expect(verdict.kind).toBe('aliasing');
    expect(verdict.reason).toContain('alias.shared');
    expect(isFailure(verdict.kind)).toBe(false);
  });

  it('calls it spared when the VM, run anyway, matches CPython', () => {
    const verdict = classify(returned(int(3)), aliasing(returned(int(3))));
    expect(verdict.kind).toBe('spared');
    expect(isFailure(verdict.kind)).toBe(false);
  });

  it('calls it spared when both sides raise the same error on the same line', () => {
    expect(classify(raised('TypeError', 4), aliasing(raised('TypeError', 4))).kind).toBe('spared');
  });

  it('still reports a program CPython cannot run as a generator problem first', () => {
    const timeout = { status: 'timeout', value: null, printed: '', error: null };
    expect(classify(timeout, aliasing(returned(int(3)))).kind).toBe('generator');
  });
});
