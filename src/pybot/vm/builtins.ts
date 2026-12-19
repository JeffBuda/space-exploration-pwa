import { lookup } from '../../lib/records';
import type { Span } from '../ast/nodes';
import { errorAt } from './errors';
import { toBool, toFloat, toInt, toRound, toStr, type Conversion } from './conversions';
import { fail, type Outcome } from './outcome';
import type { Value } from './values';

/** The builtins the VM runs, by Python name. Each later story adds its own entries here (LANGUAGE.md section 5). */
const BUILTINS: Readonly<Record<string, Conversion>> = Object.freeze({
  int: toInt,
  float: toFloat,
  str: toStr,
  bool: toBool,
  round: toRound,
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
    : builtin(args, span);
}
