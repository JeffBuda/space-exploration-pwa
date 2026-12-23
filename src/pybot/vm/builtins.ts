import { lookup } from '../../lib/records';
import type { Span } from '../ast/nodes';
import { toAbs } from './numberBuiltins';
import { toRange } from './rangeBuiltin';
import { toSum } from './summing';
import { toAll, toAny } from './reductions';
import { toEnumerate, toReversed, toZip } from './iterators';
import { toIsInstance } from './isinstance';
import { MATH_FUNCTIONS } from './mathModule';
import { errorAt } from './errors';
import { toBool, toFloat, toInt, toRound, toStr, type Conversion } from './conversions';
import { toDict, toLen, toList, toTuple } from './collectionBuiltins';
import { fail, type Outcome } from './outcome';
import type { Value } from './values';

/**
 * A builtin, whether it builds a new collection (an allocation), and whether it reads the items of its arguments (the
 * work charge, LANGUAGE.md section 8). `prints` marks print, which writes to the console and is run by console.ts,
 * because a conversion has no state to write to.
 */
interface Builtin {
  readonly run: Conversion;
  readonly builds: boolean;
  readonly readsItems: boolean;
  readonly prints?: true;
}

const plain = (run: Conversion): Builtin => ({ run, builds: false, readsItems: true });
const building = (run: Conversion): Builtin => ({ run, builds: true, readsItems: true });

const notRun: Conversion = (_args, span) =>
  fail(errorAt('NotYetSupported', 'print writes to the console, not to a value', span));

/** The builtins the VM runs, by Python name (LANGUAGE.md section 5). */
const BUILTINS: Readonly<Record<string, Builtin>> = Object.freeze({
  int: plain(toInt),
  float: plain(toFloat),
  str: plain(toStr),
  bool: plain(toBool),
  round: plain(toRound),
  abs: plain(toAbs),
  min: plain(notRun),
  max: plain(notRun),
  sum: plain(toSum),
  any: plain(toAny),
  all: plain(toAll),
  range: plain(toRange),
  len: { run: toLen, builds: false, readsItems: false },
  list: building(toList),
  tuple: building(toTuple),
  dict: building(toDict),
  sorted: building(notRun),
  enumerate: building(toEnumerate),
  zip: building(toZip),
  reversed: building(toReversed),
  isinstance: { run: toIsInstance, builds: false, readsItems: false },
  print: { run: notRun, builds: false, readsItems: true, prints: true },
});

/** Every function a value can name: the builtins and the module functions (which are named by their dotted names). */
const FUNCTIONS: Readonly<Record<string, Builtin>> = Object.freeze({
  ...BUILTINS,
  ...Object.fromEntries(
    Object.entries(MATH_FUNCTIONS).map(
      ([name, run]: readonly [string, Conversion]): readonly [string, Builtin] => [name, plain(run)]
    )
  ),
});

/** The value a global name stands for when no local or module name hides it: Python builtins only (no ambient verbs). */
export function builtinValue(name: string): Value | undefined {
  return lookup(BUILTINS, name) === undefined ? undefined : { type: 'builtin', name };
}

/** True for print, which the call runs against the console rather than through `callBuiltin`. */
export function isPrintBuiltin(name: string): boolean {
  return lookup(BUILTINS, name)?.prints === true;
}

/** Calls a builtin or module function by name with already evaluated arguments. */
export function callBuiltin(name: string, args: readonly Value[], span: Span): Outcome<Value> {
  const builtin = lookup(FUNCTIONS, name);
  return builtin === undefined
    ? fail(errorAt('NameError', `name '${name}' is not defined`, span))
    : builtin.run(args, span);
}

/** False for len: it reads no items (every collection and range knows its length), so it costs one instruction, not n/8. */
export function readsItems(name: string): boolean {
  return lookup(FUNCTIONS, name)?.readsItems !== false;
}

/** True when calling the builtin creates a list, tuple, dict or iterator, which counts against the allocation budget. */
export function buildsCollection(name: string): boolean {
  return lookup(FUNCTIONS, name)?.builds === true;
}
