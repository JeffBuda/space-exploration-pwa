import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import golden from '../../../tests/pybot/golden/run.json';
import {
  assertAccepted,
  assertAcceptedBeyondAliasing,
  assertRejected,
} from '../../../tests/pybot/support/checkAssert';
import { checkSource } from '../check/check';
import { lookup } from '../../lib/records';
import { printedText } from './console';
import type { ErrorKind } from './errors';
import { seededRandom } from './random/mersenne';
import { runWithConsole } from './run';
import { keyValue, type Value } from './values';

/**
 * Charter (L2, PB-040, PB-045, PB-138): every golden case whose owner is a landed story (S2-1, S2-2) must match
 * CPython 3.12. A returned int that CPython holds exactly but PyBot cannot (outside +/-(2^53 - 1)) must fault with
 * OverflowError, never differ. A program that uses what PyBot refuses on purpose (a negative exponent) must fault with
 * the named kind where CPython returns a value. A raise must have the same error type on the same line. Every
 * committed case has exactly one owner, so a later story cannot silently skip a golden.
 * Oracle: tests/pybot/golden/run.json, written by scripts/pybot/golden.py from real CPython 3.12.
 */

type Owner =
  | 'S2-1'
  | 'S2-2'
  | 'S2-3'
  | 'S2-4'
  | 'S2-5'
  | 'S2-6'
  | 'S2-7'
  | 'S2-8'
  | 'S3-4'
  | 'Ladder'
  | 'Check';

/** The story that makes each golden pass; `Check` means the refusal is Check's (S1-2), not the VM's. */
const OWNER: Readonly<Record<string, Owner>> = {
  prelude_import_forms: 'S3-4',
  prelude_max_min_by_explicit: 'S3-4',
  prelude_sort_by_explicit: 'S3-4',
  arith_int_ops: 'S2-2',
  augmented_collections: 'S2-3',
  augmented_number_ops: 'S2-2',
  big_int_exact: 'S2-2',
  builtin_len_list_tuple_dict: 'S2-3',
  comparisons_and_logic: 'S2-3',
  dict_basics: 'S2-3',
  dict_construction_and_equality: 'S2-3',
  dict_counting_patterns: 'S2-3',
  dict_methods_every: 'S2-3',
  enumerate_and_zip: 'S2-4',
  error_after_print: 'S2-4',
  error_append_two_args: 'S2-3',
  error_attribute_missing: 'S2-3',
  error_attribute_read: 'S2-3',
  error_compare_dicts: 'S2-3',
  error_compare_list_with_int: 'S2-3',
  error_dict_from_ints: 'S2-3',
  error_dict_pop_missing: 'S2-3',
  error_dict_pop_missing_int: 'S2-3',
  error_dict_update_bad_pair: 'S2-3',
  error_dict_update_not_pairs: 'S2-3',
  error_extend_int: 'S2-3',
  error_float_floor_div_zero: 'S2-2',
  error_float_modulo_zero: 'S2-2',
  error_float_of_text: 'S2-2',
  error_floor_div_zero: 'S2-2',
  error_in_int: 'S2-3',
  error_index: 'S2-3',
  error_insert_float_index: 'S2-3',
  error_int_not_subscriptable: 'S2-3',
  error_int_of_inf: 'S2-2',
  error_int_of_none: 'S2-2',
  error_int_of_text: 'S2-2',
  error_int_plus_str: 'S2-3',
  error_iterate_int: 'S2-3',
  error_join_non_str: 'S2-3',
  error_key: 'S2-3',
  error_key_int: 'S2-3',
  error_len_of_int: 'S2-3',
  error_len_two_args: 'S2-3',
  error_list_assign_index: 'S2-3',
  error_list_iadd_int: 'S2-3',
  error_list_index_float: 'S2-3',
  error_list_index_missing: 'S2-3',
  error_list_index_negative: 'S2-3',
  error_list_index_str: 'S2-3',
  error_list_index_window: 'S2-3',
  error_list_of_int: 'S2-3',
  error_list_plus_tuple: 'S2-3',
  error_min_empty: 'S2-4',
  error_module_level: 'Check',
  error_modulo_zero: 'S2-2',
  error_pop_empty_list: 'S2-3',
  error_pop_float_index: 'S2-3',
  error_pop_index_range: 'S2-3',
  error_random_choice_empty: 'S2-5',
  error_random_randint_float: 'S2-5',
  error_random_randrange_empty: 'S2-5',
  error_random_sample_float_k: 'S2-5',
  error_random_sample_too_big: 'S2-5',
  error_random_shuffle_tuple: 'S2-5',
  error_range_zero_step: 'S2-4',
  error_remove_missing: 'S2-3',
  error_replace_int: 'S2-3',
  error_reversed_int: 'S2-4',
  error_round_inf: 'S2-2',
  error_round_nan: 'S2-2',
  error_round_text: 'S2-2',
  error_sequence_times_float: 'S2-3',
  error_sort_mixed_types: 'S2-3',
  error_sort_nested_mixed: 'S2-3',
  error_split_empty_separator: 'S2-3',
  error_startswith_int: 'S2-3',
  error_str_in_int: 'S2-3',
  error_str_index: 'S2-3',
  error_str_index_float: 'S2-3',
  error_str_item_assign: 'S2-3',
  error_str_plus_int: 'S2-3',
  error_str_times_str: 'S2-3',
  error_sum_text: 'S2-4',
  error_tuple_index: 'S2-3',
  error_tuple_item_assign: 'S2-3',
  error_tuple_plus_list: 'S2-3',
  error_type_mixed: 'S2-1',
  error_unhashable_contains: 'S2-3',
  error_unhashable_key: 'S2-3',
  error_upper_with_arg: 'S2-3',
  error_view_not_subscriptable: 'S2-3',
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
  isinstance_builtin: 'Ladder',
  kwargs_and_defaults: 'Ladder',
  lambda_expressions: 'Ladder',
  list_aliasing: 'S2-8',
  list_comprehensions: 'Ladder',
  list_item_assignment: 'S2-3',
  list_methods: 'S2-3',
  list_methods_every: 'S2-3',
  list_sort_orderings: 'S2-3',
  loops_break_continue: 'S2-4',
  loops_over_collections: 'S2-3',
  math_and_random: 'Check',
  math_domain_error: 'S2-4',
  math_functions: 'S2-4',
  membership_variants: 'S2-3',
  min_max_any_all: 'S2-4',
  mixed_int_float: 'S2-2',
  mixed_int_float_ops: 'S2-2',
  module_constant_read: 'S2-1',
  module_without_main: 'Check',
  nan_collection_semantics: 'S2-3',
  negative_and_boundary_indexing: 'S2-3',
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
  print_and_console: 'S2-4',
  print_survives_fault: 'S2-4',
  range_forms: 'S2-4',
  range_lazy_loop: 'S2-4',
  random_draws: 'S2-5',
  recursion_and_helpers: 'S2-1',
  refused_bool_dict_key: 'S2-3',
  refused_float_dict_key: 'S2-3',
  refused_int_method: 'S2-3',
  refused_list_changed_through_result: 'S2-3',
  refused_list_copy: 'S2-3',
  refused_method_without_call: 'S2-3',
  refused_nan_in_collection: 'S2-3',
  refused_str_title: 'S2-3',
  refused_tuple_dict_key: 'S2-3',
  round_half_even_table: 'S2-2',
  round_rules: 'Check',
  scope_shadowing: 'S2-1',
  seq_collection_truthiness: 'S2-3',
  sequence_arithmetic: 'S2-3',
  sequence_ordering_and_equality: 'S2-3',
  sorted_and_builtins: 'S2-4',
  str_case_methods: 'S2-3',
  str_indexing_len_in: 'S2-3',
  str_join_variants: 'S2-3',
  str_of_scalars: 'S2-2',
  str_prefix_suffix_variants: 'S2-3',
  str_split_variants: 'S2-3',
  str_strip_replace_variants: 'S2-3',
  str_text_of_collections: 'S2-3',
  string_basics: 'S2-3',
  string_methods: 'S2-3',
  sum_float_compensation: 'S2-4',
  true_div_is_float: 'S2-1',
  tuple_behaviour: 'S2-3',
  tuples_and_unpacking: 'S2-4',
  zip_enumerate_reversed: 'S2-4',
};

/** CPython returns a value here, but the program uses something PyBot refuses on purpose, so the VM must fault. */
const REFUSED_ON_PURPOSE: Readonly<Record<string, ErrorKind>> = {
  mixed_int_float: 'NotYetSupported',
  refused_bool_dict_key: 'NotYetSupported',
  refused_float_dict_key: 'NotYetSupported',
  refused_int_method: 'NotYetSupported',
  refused_list_changed_through_result: 'NotYetSupported',
  refused_list_copy: 'NotYetSupported',
  refused_method_without_call: 'NotYetSupported',
  refused_nan_in_collection: 'NotYetSupported',
  refused_str_title: 'NotYetSupported',
  refused_tuple_dict_key: 'NotYetSupported',
};

const LANDED: readonly Owner[] = ['S2-1', 'S2-2', 'S2-3', 'S2-4', 'S2-5', 'S2-7', 'S3-4', 'Ladder'];

/** Cases the differential fuzzer wrote (S2-7): a sample of its programs and every minimised difference. */
const FUZZ_PREFIX = 'fuzz_';

const ownerOf = (name: string): Owner =>
  name.startsWith(FUZZ_PREFIX) ? 'S2-7' : (lookup(OWNER, name) ?? 'Check');

/** A value in one comparable shape. Numbers are compared as numbers, so the golden's "2.0" and the VM's 2 agree. */
interface Normal {
  readonly type: string;
  readonly value?: string | boolean;
  readonly items?: readonly Normal[];
}

interface GoldenValue {
  readonly type: string;
  readonly value?: string | boolean;
  readonly items?: readonly (GoldenValue | readonly GoldenValue[])[];
}

/** A dict is a list of [key, value] pairs in the golden; both sides flatten it to key, value, key, value. */
function normalizeGolden(value: GoldenValue): Normal {
  if (value.items !== undefined) {
    const parts = value.items.flatMap((item) => ('type' in item ? [item] : item));
    return { type: value.type, items: parts.map(normalizeGolden) };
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
    case 'dict':
      return {
        type: 'dict',
        items: [...value.entries].flatMap(([key, item]) => [
          normalizeValue(keyValue(key)),
          normalizeValue(item),
        ]),
      };
    case 'view':
      return { type: 'view' };
    case 'function':
    case 'lambda':
      return { type: 'function' };
    case 'builtin':
      return { type: 'builtin', value: value.name };
    case 'range':
      return { type: 'range' };
    case 'iterator':
      return { type: 'iterator' };
    case 'record':
      return { type: 'record' };
    case 'command':
      return { type: 'command' };
    case 'module':
      return { type: 'module', value: value.name };
  }
}

/** True when a golden int is outside PyBot's range, so PyBot must fault where CPython returns it exactly. */
function holdsUnsafeInt(value: GoldenValue): boolean {
  if (value.items !== undefined) {
    return value.items.flatMap((item) => ('type' in item ? [item] : item)).some(holdsUnsafeInt);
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
  cases.filter((item) => ownerOf(item.name) === story);
const owned = cases.filter((item) => LANDED.includes(ownerOf(item.name)));

describe('golden ownership (L2)', () => {
  it('gives every committed run golden exactly one owner, so none can be skipped', () => {
    const hand = cases.map((item) => item.name).filter((name) => !name.startsWith(FUZZ_PREFIX));
    expect(Object.keys(OWNER).sort()).toEqual(hand.sort());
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

describe('golden ownership: the S2-4 goldens', () => {
  it('owns the builtins, print and the math functions that S2-4 runs', () => {
    expect(ownedBy('S2-4').map((item) => item.name)).toEqual(
      [
        'enumerate_and_zip',
        'error_after_print',
        'error_min_empty',
        'error_range_zero_step',
        'error_reversed_int',
        'error_sum_text',
        'float_printing',
        'loops_break_continue',
        'math_domain_error',
        'math_functions',
        'min_max_any_all',
        'print_and_console',
        'print_survives_fault',
        'range_forms',
        'range_lazy_loop',
        'sorted_and_builtins',
        'sum_float_compensation',
        'tuples_and_unpacking',
        'zip_enumerate_reversed',
      ].sort()
    );
  });
});

describe('golden ownership: the S2-5 goldens', () => {
  it('owns the random module goldens that S2-5 runs', () => {
    expect(ownedBy('S2-5').map((item) => item.name)).toEqual([
      'error_random_choice_empty',
      'error_random_randint_float',
      'error_random_randrange_empty',
      'error_random_sample_float_k',
      'error_random_sample_too_big',
      'error_random_shuffle_tuple',
      'random_draws',
    ]);
  });

  it('records the host seed that the VM run uses, so the CPython and VM draws are the same', () => {
    expect(golden.randomSeed).toBe(1);
  });
});

describe('golden ownership: the S2-7 fuzzer cases', () => {
  it('owns every fuzzer case, so CI replays the differential sample and each minimised difference', () => {
    const names = ownedBy('S2-7').map((item) => item.name);
    expect(names.length).toBeGreaterThan(0);
    expect(names.every((name) => name.startsWith(FUZZ_PREFIX))).toBe(true);
  });
});

describe('golden: Check refuses the program that seeds the generator (L2, PB-049)', () => {
  it('rejects math_and_random, whose random.seed(1) sits at the top level, where only definitions may go', () => {
    const messages = assertRejected(sourceOf('math_and_random')).map((item) => item.message);
    expect(messages).toEqual([
      'Only import, from ... import, def and constant assignments are allowed at the top level. Move this line into a def, such as main().',
    ]);
  });
});

describe('golden: Check refuses what the VM must never see (L2, PB-138)', () => {
  it('rejects round_rules, which calls round with two arguments', () => {
    const diagnostics = assertRejected(sourceOf('round_rules'));
    expect(diagnostics.map((item) => item.code)).toContain('call.round_arity');
  });
});

/** The corpus programs the aliasing rule refuses, each as `code@line` in source order. */
const REFUSED_BY_ALIASING: Readonly<Record<string, readonly string[]>> = {
  augmented_collections: ['alias.nested@22', 'alias.nested@24', 'alias.nested@25'],
  dict_counting_patterns: ['alias.nested@13'],
  list_aliasing: ['alias.shared@4'],
  list_item_assignment: [
    'alias.nested@8',
    'alias.nested@9',
    'alias.nested@10',
    'alias.nested@12',
    'alias.nested@13',
    'alias.nested@15',
  ],
  refused_list_changed_through_result: ['alias.unnamed@3'],
  fuzz_s7_066: ['alias.augment@27'],
};

const aliasingFindings = (name: string): readonly string[] => {
  const outcome = checkSource(sourceOf(name));
  return outcome.ok
    ? []
    : outcome.diagnostics
        .filter((item) => item.code.startsWith('alias.'))
        .map((item) => `${item.code}@${item.span.line}`);
};

describe('golden: Check refuses the programs whose lists PyBot would copy where CPython shares (L2, PB-125, PB-126)', () => {
  it('owns list_aliasing, the one golden whose answer depends on the aliasing rule', () => {
    expect(ownedBy('S2-8').map((item) => item.name)).toEqual(['list_aliasing']);
  });

  it('rejects list_aliasing at the line that gives first a second name, and names both', () => {
    const [diagnostic] = assertRejected(sourceOf('list_aliasing'));
    expect(diagnostic).toMatchObject({ code: 'alias.shared', span: { line: 4 } });
    expect(diagnostic?.message).toContain(
      'second could be the same list or dict as first (line 3)'
    );
  });

  it('shows the rule is needed: run anyway, the VM answers differently from CPython on list_aliasing', () => {
    const item = cases.find((candidate) => candidate.name === 'list_aliasing');
    const report = runWithConsole(
      assertAcceptedBeyondAliasing(sourceOf('list_aliasing')),
      seededRandom(golden.randomSeed)
    );
    expect(item?.outcome.value).not.toBeNull();
    expect(report.outcome.status).toBe('returned');
    if (report.outcome.status === 'returned' && item?.outcome.value) {
      expect(normalizeValue(report.outcome.value)).not.toEqual(normalizeGolden(item.outcome.value));
    }
  });

  it.each(Object.entries(REFUSED_BY_ALIASING))('rejects %s with %j', (name, findings) => {
    expect(aliasingFindings(name)).toEqual(findings);
  });

  it('refuses fuzz_s7_066 although the VM matches CPython on it, and accepts it once n0 = n0 + t0[1] replaces +=', () => {
    const original = sourceOf('fuzz_s7_066');
    const fixed = original.replace('n0 += t0[1]', 'n0 = n0 + t0[1]');
    expect(fixed).not.toBe(original);
    const answer = (program: ReturnType<typeof assertAccepted>) =>
      runWithConsole(program, seededRandom(golden.randomSeed)).outcome;
    expect(answer(assertAccepted(fixed))).toEqual(answer(assertAcceptedBeyondAliasing(original)));
  });

  it('refuses no other golden program, so every program Check accepts is one the VM matches CPython on', () => {
    const others = cases
      .map((item) => item.name)
      .filter((name) => lookup(REFUSED_BY_ALIASING, name) === undefined);
    expect(others.flatMap(aliasingFindings)).toEqual([]);
  });
});

describe('golden: the VM matches CPython 3.12 on the landed stories (L2, PB-040, PB-045)', () => {
  it.each(owned)('$name matches CPython', (item) => {
    const report = runWithConsole(
      assertAcceptedBeyondAliasing(sourceOf(item.name)),
      seededRandom(golden.randomSeed)
    );
    expect(printedText(report.console)).toBe(item.outcome.printed);
    const outcome = report.outcome;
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
