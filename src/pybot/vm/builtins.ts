import { lookup } from '../../lib/records';
import type { Span } from '../ast/nodes';
import { errorAt } from './errors';
import { toBool, toFloat, toInt, toRound, toStr, type Conversion } from './conversions';
import { toDict, toLen, toList, toTuple } from './collectionBuiltins';
import { fail, type Outcome } from './outcome';
import type { Value } from './values';

/** A builtin, and whether it builds a new collection, which counts against the allocation budget. */
interface Builtin {
  readonly run: Conversion;
  readonly builds: boolean;
}

const plain = (run: Conversion): Builtin => ({ run, builds: false });
const building = (run: Conversion): Builtin => ({ run, builds: true });

/** The builtins the VM runs, by Python name. Each later story adds its own entries here (LANGUAGE.md section 5). */
const BUILTINS: Readonly<Record<string, Builtin>> = Object.freeze({
  int: plain(toInt),
  float: plain(toFloat),
  str: plain(toStr),
  bool: plain(toBool),
  round: plain(toRound),
  len: plain(toLen),
  list: building(toList),
  tuple: building(toTuple),
  dict: building(toDict),
});

/** The value a global name stands for when no local or module name hides it, or undefined if it is no builtin. */
export function builtinValue(name: string): Value | undefined {
  return lookup(BUILTINS, name) === undefined ? undefined : { type: 'builtin', name };
}

/** Calls a builtin by name with already evaluated arguments. */
export function callBuiltin(name: string, args: readonly Value[], span: Span): Outcome<Value> {
  const builtin = lookup(BUILTINS, name);
  return builtin === undefined
    ? fail(errorAt('NameError', `name '${name}' is not defined`, span))
    : builtin.run(args, span);
}

/** True when calling the builtin creates a list, tuple or dict. */
export function buildsCollection(name: string): boolean {
  return lookup(BUILTINS, name)?.builds === true;
}
