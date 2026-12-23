import type { Span } from '../ast/nodes';
import { PYBOT_LIMITS } from '../limits';
import type { Conversion } from './conversions';
import { errorAt } from './errors';
import { fail, ok, type Outcome } from './outcome';
import { boolValue, type Value } from './values';

const TYPE_BUILTINS: readonly string[] = Object.freeze([
  'int',
  'float',
  'str',
  'bool',
  'list',
  'dict',
  'tuple',
]);

function matchesTypeName(value: Value, name: string): boolean {
  if (name === 'int') {
    return value.type === 'int' || value.type === 'bool';
  }
  return value.type === name;
}

function checkClassInfo(
  value: Value,
  classInfo: Value,
  depth: number,
  span: Span
): Outcome<boolean> {
  if (depth > PYBOT_LIMITS.maxNesting) {
    return fail(errorAt('RecursionError', 'maximum recursion depth exceeded', span));
  }
  if (classInfo.type === 'builtin' && TYPE_BUILTINS.includes(classInfo.name)) {
    return ok(matchesTypeName(value, classInfo.name));
  }
  if (classInfo.type === 'tuple') {
    return classInfo.items.reduce<Outcome<boolean>>((acc, item) => {
      if (!acc.ok) {
        return acc;
      }
      const next = checkClassInfo(value, item, depth + 1, span);
      return next.ok ? ok(acc.value || next.value) : next;
    }, ok(false));
  }
  return fail(
    errorAt('TypeError', 'isinstance() arg 2 must be a type, a tuple of types, or a union', span)
  );
}

/**
 * Python's `isinstance(obj, class_or_tuple)` over PyBot's 7 built-in types (`int`, `float`, `str`, `bool`,
 * `list`, `dict`, `tuple`) and arbitrarily nested tuples of them. Matches CPython's `bool` subclass of `int`.
 */
export const toIsInstance: Conversion = (args, span) => {
  if (args.length !== 2) {
    return fail(errorAt('TypeError', `isinstance expected 2 arguments, got ${args.length}`, span));
  }
  const matched = checkClassInfo(args[0], args[1], 0, span);
  return matched.ok ? ok(boolValue(matched.value)) : matched;
};
