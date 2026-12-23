import type { Span } from '../ast/nodes';
import type { CallArgs, KeywordArgs } from './arguments';
import { errorAt, type PyError } from './errors';
import { fail, ok, type Outcome } from './outcome';
import { floatValue, intValue, isIntInRange, typeName, type Value } from './values';

export interface ParamBindingSpec {
  readonly fnName: string;
  readonly names: readonly string[];
  readonly required: number;
}

export interface StrictNumber {
  readonly isFloat: boolean;
  readonly value: number;
}

function rejectUnknownKw(
  fnName: string,
  keywords: KeywordArgs,
  allowed: readonly string[],
  span: Span
): PyError | undefined {
  const bad = [...keywords.keys()].find((key) => !allowed.includes(key));
  return bad === undefined
    ? undefined
    : errorAt('TypeError', `${fnName}() got an unexpected keyword argument '${bad}'`, span);
}

function mergeKeywordEntries(
  fnName: string,
  initial: ReadonlyMap<string, Value>,
  keywords: KeywordArgs,
  span: Span
): Outcome<ReadonlyMap<string, Value>> {
  return [...keywords.entries()].reduce<Outcome<ReadonlyMap<string, Value>>>(
    (acc, entry: readonly [string, Value]) => {
      if (!acc.ok) {
        return acc;
      }
      const [key, value] = entry;
      return acc.value.has(key)
        ? fail(errorAt('TypeError', `${fnName}() got multiple values for argument '${key}'`, span))
        : ok(new Map([...acc.value, [key, value]]));
    },
    ok(initial)
  );
}

/** Binds positional and keyword arguments for `pybot.fluent.v1.notes` functions. */
export function bindNotesArgs(
  spec: ParamBindingSpec,
  callArgs: CallArgs,
  span: Span
): Outcome<ReadonlyMap<string, Value>> {
  const badKw = rejectUnknownKw(spec.fnName, callArgs.keywords, spec.names, span);
  if (badKw !== undefined) {
    return fail(badKw);
  }
  if (callArgs.positional.length > spec.names.length) {
    return fail(
      errorAt(
        'TypeError',
        `${spec.fnName}() takes at most ${spec.names.length} positional arguments (${callArgs.positional.length} given)`,
        span
      )
    );
  }
  const initial = new Map<string, Value>(
    callArgs.positional.map((val, idx) => [spec.names[idx], val] as const)
  );
  const merged = mergeKeywordEntries(spec.fnName, initial, callArgs.keywords, span);
  if (!merged.ok) {
    return merged;
  }
  const missing = spec.names.slice(0, spec.required).filter((name) => !merged.value.has(name));
  return missing.length > 0
    ? fail(errorAt('TypeError', `${spec.fnName}() missing required argument '${missing[0]}'`, span))
    : merged;
}

export function requireKey(fnName: string, value: Value | undefined, span: Span): Outcome<string> {
  return value?.type === 'str'
    ? ok(value.value)
    : fail(
        errorAt(
          'TypeError',
          `${fnName}() argument 'key' must be str, not ${value === undefined ? 'NoneType' : typeName(value)}`,
          span
        )
      );
}

/** Strict numeric check excluding `bool` (Python treats `bool` as an `int` subclass). */
export function strictNumericOf(value: Value | undefined): StrictNumber | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (value.type === 'int') {
    return { isFloat: false, value: value.value };
  }
  return value.type === 'float' ? { isFloat: true, value: value.value } : undefined;
}

export function requireFiniteNumber(
  fnName: string,
  param: string,
  value: Value | undefined,
  span: Span
): Outcome<StrictNumber> {
  const num = strictNumericOf(value);
  if (num === undefined) {
    return fail(
      errorAt(
        'TypeError',
        `${fnName}() argument '${param}' must be int or float (not bool), not ${value === undefined ? 'NoneType' : typeName(value)}`,
        span
      )
    );
  }
  return Number.isFinite(num.value)
    ? ok(num)
    : fail(
        errorAt(
          'MemoryTypeError',
          `${fnName}() argument '${param}' must be finite, because JSON memory has no nan or inf`,
          span
        )
      );
}

export function resolveIncrementSum(
  current: StrictNumber,
  delta: StrictNumber,
  span: Span
): Outcome<Value> {
  const sum = current.value + delta.value;
  if (!Number.isFinite(sum)) {
    return fail(
      errorAt('MemoryTypeError', 'increment() result must be finite to store in memory', span)
    );
  }
  if (current.isFloat || delta.isFloat) {
    return ok(floatValue(sum));
  }
  return isIntInRange(sum)
    ? ok(intValue(sum))
    : fail(errorAt('OverflowError', 'integer overflow in increment()', span));
}
