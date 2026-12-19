import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import golden from '../../../tests/pybot/golden/run.json';
import { assertAccepted, assertRejected } from '../../../tests/pybot/support/checkAssert';
import { lookup } from '../../lib/records';
import type { ErrorKind } from './errors';
import { evaluateMain } from './run';
import type { Value } from './values';

/**
 * Charter (L2, PB-040, PB-045, PB-138): every golden case whose owner is a landed story (S2-1, S2-2) must match
 * CPython 3.12. A returned int that CPython holds exactly but PyBot cannot (outside +/-(2^53 - 1)) must fault with
 * OverflowError, never differ. A program that uses what PyBot refuses on purpose (a negative exponent) must fault with
 * the named kind where CPython returns a value. A raise must have the same error type on the same line. Every
 * committed case has exactly one owner, so a later story cannot silently skip a golden.
 * Oracle: tests/pybot/golden/run.json, written by scripts/pybot/golden.py from real CPython 3.12.
 */

type Owner = 'S2-1' | 'S2-2' | 'S2-3' | 'S2-4' | 'S2-5' | 'S2-6' | 'Check';

/** The story that makes each golden pass; `Check` means the refusal is Check's (S1-2), not the VM's. */
const OWNER: Readonly<Record<string, Owner>> = {
  arith_int_ops: 'S2-2',
  augmented_number_ops: 'S2-2',
  big_int_exact: 'S2-2',
  comparisons_and_logic: 'S2-3',
  dict_basics: 'S2-3',
  enumerate_and_zip: 'S2-4',
  error_after_print: 'S2-4',
  error_float_floor_div_zero: 'S2-2',
  error_float_modulo_zero: 'S2-2',
  error_float_of_text: 'S2-2',
  error_floor_div_zero: 'S2-2',
  error_int_of_inf: 'S2-2',
  error_int_of_none: 'S2-2',
  error_int_of_text: 'S2-2',
  error_index: 'S2-3',
  error_key: 'S2-3',
  error_modulo_zero: 'S2-2',
  error_module_level: 'Check',
  error_round_inf: 'S2-2',
  error_round_nan: 'S2-2',
  error_round_text: 'S2-2',
  error_type_mixed: 'S2-1',
  error_zero_division: 'S2-1',
  float_floor_div_mod_grid: 'S2-2',
  float_printing: 'S2-4',
  float_str_arithmetic: 'S2-2',
  float_str_random_bits: 'S2-2',
  float_str_random_decimals: 'S2-2',
  float_str_thresholds: 'S2-2',
  floor_div_and_mod: 'S2-2',
  int_float_conversions: 'S2-2',
  int_floor_div_grid: 'S2-2',
  int_modulo_grid: 'S2-2',
  list_aliasing: 'S2-3',
  list_methods: 'S2-3',
  loops_break_continue: 'S2-4',
  math_and_random: 'S2-4',
  mixed_int_float: 'S2-2',
  mixed_int_float_ops: 'S2-2',
  module_constant_read: 'S2-1',
  module_without_main: 'Check',
  number_comparisons: 'S2-2',
  overflow_add: 'S2-2',
  overflow_int_of_float: 'S2-2',
  overflow_int_of_text: 'S2-2',
  overflow_mul: 'S2-2',
  overflow_pow: 'S2-2',
  overflow_pow_negative_base: 'S2-2',
  overflow_round_of_float: 'S2-2',
  overflow_sub: 'S2-2',
  pow_exact_ints: 'S2-2',
  recursion_and_helpers: 'S2-1',
  round_half_even_table: 'S2-2',
  round_rules: 'Check',
  scope_shadowing: 'S2-1',
  sorted_and_builtins: 'S2-4',
  str_of_scalars: 'S2-2',
  string_basics: 'S2-3',
  string_methods: 'S2-3',
  true_div_is_float: 'S2-1',
  tuples_and_unpacking: 'S2-4',
};

/** CPython returns a value here, but the program uses something PyBot refuses on purpose, so the VM must fault. */
const REFUSED_ON_PURPOSE: Readonly<Record<string, ErrorKind>> = {
  mixed_int_float: 'NotYetSupported',
};

const LANDED: readonly Owner[] = ['S2-1', 'S2-2'];

/** A value in one comparable shape. Numbers are compared as numbers, so the golden's "2.0" and the VM's 2 agree. */
interface Normal {
  readonly type: string;
  readonly value?: string | boolean;
  readonly items?: readonly Normal[];
}

interface GoldenValue {
  readonly type: string;
  readonly value?: string | boolean;
  readonly items?: readonly GoldenValue[];
}

function normalizeGolden(value: GoldenValue): Normal {
  if (value.items !== undefined) {
    return { type: value.type, items: value.items.map(normalizeGolden) };
  }
  return value.type === 'int' || value.type === 'float'
    ? { type: value.type, value: String(Number(value.value)) }
    : { type: value.type, value: value.value };
}

function normalizeValue(value: Value): Normal {
  switch (value.type) {
    case 'None':
      return { type: 'None' };
    case 'bool':
      return { type: 'bool', value: value.value };
    case 'int':
    case 'float':
      return { type: value.type, value: String(value.value) };
    case 'str':
      return { type: 'str', value: value.value };
    case 'list':
    case 'tuple':
      return { type: value.type, items: value.items.map(normalizeValue) };
    case 'function':
      return { type: 'function' };
    case 'builtin':
      return { type: 'builtin', value: value.name };
  }
}

/** True when a golden int is outside PyBot's range, so PyBot must fault where CPython returns it exactly. */
function holdsUnsafeInt(value: GoldenValue): boolean {
  if (value.items !== undefined) {
    return value.items.some(holdsUnsafeInt);
  }
  return value.type === 'int' && !Number.isSafeInteger(Number(value.value));
}

function sourceOf(name: string): string {
  const path = fileURLToPath(
    new URL(`../../../tests/pybot/corpus/run/${name}.py`, import.meta.url)
  );
  return readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
}

const cases = golden.cases;
const ownedBy = (story: Owner): typeof cases =>
  cases.filter((item) => lookup(OWNER, item.name) === story);
const owned = cases.filter((item) => LANDED.includes(lookup(OWNER, item.name) ?? 'Check'));

describe('golden ownership (L2)', () => {
  it('gives every committed run golden exactly one owner, so none can be skipped', () => {
    expect(Object.keys(OWNER).sort()).toEqual(cases.map((item) => item.name).sort());
  });

  it('owns the S2-1 goldens that S2-1 can already run', () => {
    expect(ownedBy('S2-1').map((item) => item.name)).toEqual([
      'error_type_mixed',
      'error_zero_division',
      'module_constant_read',
      'recursion_and_helpers',
      'scope_shadowing',
      'true_div_is_float',
    ]);
  });

  it('owns the S2-2 goldens: the number operators, conversions, overflow and float text', () => {
    expect(ownedBy('S2-2').map((item) => item.name)).toEqual([
      'arith_int_ops',
      'augmented_number_ops',
      'big_int_exact',
      'error_float_floor_div_zero',
      'error_float_modulo_zero',
      'error_float_of_text',
      'error_floor_div_zero',
      'error_int_of_inf',
      'error_int_of_none',
      'error_int_of_text',
      'error_modulo_zero',
      'error_round_inf',
      'error_round_nan',
      'error_round_text',
      'float_floor_div_mod_grid',
      'float_str_arithmetic',
      'float_str_random_bits',
      'float_str_random_decimals',
      'float_str_thresholds',
      'floor_div_and_mod',
      'int_float_conversions',
      'int_floor_div_grid',
      'int_modulo_grid',
      'mixed_int_float',
      'mixed_int_float_ops',
      'number_comparisons',
      'overflow_add',
      'overflow_int_of_float',
      'overflow_int_of_text',
      'overflow_mul',
      'overflow_pow',
      'overflow_pow_negative_base',
      'overflow_round_of_float',
      'overflow_sub',
      'pow_exact_ints',
      'round_half_even_table',
      'str_of_scalars',
    ]);
  });

  it('hands float_printing to S2-4, because print needs the console that survives a fault', () => {
    expect(lookup(OWNER, 'float_printing')).toBe('S2-4');
  });
});

describe('golden: Check refuses what the VM must never see (L2, PB-138)', () => {
  it('rejects round_rules, which calls round with two arguments', () => {
    const diagnostics = assertRejected(sourceOf('round_rules'));
    expect(diagnostics.map((item) => item.code)).toContain('call.round_arity');
  });
});

describe('golden: the VM matches CPython 3.12 on the landed stories (L2, PB-040, PB-045)', () => {
  it.each(owned)('$name matches CPython', (item) => {
    expect(item.outcome.printed).toBe('');
    const outcome = evaluateMain(assertAccepted(sourceOf(item.name)));
    const refused = lookup(REFUSED_ON_PURPOSE, item.name);
    if (refused !== undefined) {
      expect(item.outcome.status).toBe('returned');
      expect(outcome).toMatchObject({ status: 'raised', error: { kind: refused } });
      return;
    }
    if (item.outcome.status === 'raised') {
      expect(outcome).toMatchObject({
        status: 'raised',
        error: { kind: item.outcome.error?.type, span: { line: item.outcome.error?.line } },
      });
      return;
    }
    const expected = item.outcome.value;
    if (expected === null) {
      throw new Error(`${item.name}: a returned golden must carry a value`);
    }
    if (holdsUnsafeInt(expected)) {
      expect(outcome).toMatchObject({ status: 'raised', error: { kind: 'OverflowError' } });
      return;
    }
    expect(outcome.status).toBe('returned');
    if (outcome.status === 'returned') {
      expect(normalizeValue(outcome.value)).toEqual(normalizeGolden(expected));
    }
  });
});
