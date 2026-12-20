import { describe, expect, it } from 'vitest';
import { readCorpus, readJson, GOLDEN_PATH } from '../goldenFiles.mjs';
import { runPyBot } from '../../../tests/pybot/support/fuzzTarget.ts';

const golden = readJson(GOLDEN_PATH);
const sourceByName = new Map(readCorpus().map((item) => [item.name, item.source]));
const goldenByName = new Map(golden.cases.map((item) => [item.name, item.outcome]));

/** Goldens that the VM already runs exactly (S2-2 to S2-5); a later story's golden is not compared here. */
const RUN_EXACTLY = [
  'arith_int_ops',
  'dict_basics',
  'float_str_thresholds',
  'int_floor_div_grid',
  'list_methods',
  'str_join_variants',
  'tuples_and_unpacking',
  'zip_enumerate_reversed',
  'error_zero_division',
  'error_index',
];

describe('fuzzTarget: encodes a PyBot run in the CPython golden shape (S2-7)', () => {
  it('returns an int as a decimal string', () => {
    expect(runPyBot('def main():\n    return 2 + 3\n')).toMatchObject({
      status: 'returned',
      value: { type: 'int', value: '5' },
      printed: '',
      error: null,
    });
  });

  it('keeps the float tag, so 2.0 is not 2', () => {
    expect(runPyBot('def main():\n    return 2.0 / 1\n')).toMatchObject({
      status: 'returned',
      value: { type: 'float', value: '2.0' },
    });
  });

  it('encodes a dict as key and value pairs in insertion order', () => {
    expect(runPyBot("def main():\n    return {'b': 1, 'a': 2}\n")).toMatchObject({
      value: {
        type: 'dict',
        items: [
          [
            { type: 'str', value: 'b' },
            { type: 'int', value: '1' },
          ],
          [
            { type: 'str', value: 'a' },
            { type: 'int', value: '2' },
          ],
        ],
      },
    });
  });

  it('reports a fault with its error type and line', () => {
    expect(runPyBot('def main():\n    return 1 // 0\n')).toMatchObject({
      status: 'raised',
      value: null,
      error: { type: 'ZeroDivisionError', line: 2 },
    });
  });

  it('reports a program Check refuses as refused, with the line', () => {
    expect(runPyBot('def main():\n    return lambda: 1\n')).toMatchObject({
      status: 'refused',
      line: 2,
    });
  });

  it('keeps the printed text that came before a fault', () => {
    expect(runPyBot("def main():\n    print(1, 'a')\n    return 1 // 0\n")).toMatchObject({
      status: 'raised',
      printed: '1 a\n',
    });
  });
});

describe('fuzzTarget: reproduces the CPython goldens text for text (S2-7, L2 and L4)', () => {
  it.each(RUN_EXACTLY)('%s matches the committed CPython 3.12 outcome exactly', (name) => {
    const source = sourceByName.get(name);
    expect(source, `${name} is in the corpus`).toBeDefined();
    const { status, value, printed, error } = runPyBot(source);
    const expected = goldenByName.get(name);
    expect({ status, value, printed, error }).toEqual({
      status: expected.status,
      value: expected.value ?? null,
      printed: expected.printed,
      error: expected.error ? { type: expected.error.type, line: expected.error.line } : null,
    });
  });
});

describe('fuzzTarget: a refusal that is only the aliasing rule carries what the VM would answer (S2-8, PB-126)', () => {
  const shared =
    'def main():\n    first = [1]\n    second = first\n    second.append(2)\n    return first\n';

  it('reports aliasing with the code, the line and the VM answer from running anyway', () => {
    expect(runPyBot(shared)).toMatchObject({
      status: 'aliasing',
      code: 'alias.shared',
      line: 4,
      ran: { status: 'returned', value: { type: 'list', items: [{ type: 'int', value: '1' }] } },
    });
  });

  it('reports a refusal for any other rule as refused, even when the aliasing rule also fires', () => {
    const source = `${shared.replace('return first', 'return lambda: 1')}`;
    expect(runPyBot(source).status).toBe('refused');
  });
});
