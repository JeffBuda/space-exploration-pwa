import type { FunctionDefNode, LambdaNode, Span } from '../ast/nodes';
import type { CommandArg } from '../verbs/table';
import { rangeLength } from './rangeMath';

/**
 * A PyBot value (LANGUAGE.md section 3). `int` and `float` are both JavaScript numbers, so the tag is what tells
 * `4 // 2` (an int) from `4 / 2` (a float); `bool` is kept apart and behaves as an int in arithmetic.
 */
export type Value =
  | { readonly type: 'None' }
  | { readonly type: 'bool'; readonly value: boolean }
  | { readonly type: 'int'; readonly value: number }
  | { readonly type: 'float'; readonly value: number }
  | { readonly type: 'str'; readonly value: string }
  | { readonly type: 'list'; readonly items: readonly Value[] }
  | { readonly type: 'tuple'; readonly items: readonly Value[] }
  | { readonly type: 'dict'; readonly entries: DictEntries }
  | { readonly type: 'view'; readonly kind: ViewKind; readonly entries: DictEntries }
  | FunctionValue
  | LambdaValue
  | { readonly type: 'builtin'; readonly name: string }
  | { readonly type: 'range'; readonly start: number; readonly stop: number; readonly step: number }
  | { readonly type: 'iterator'; readonly name: IteratorName; readonly items: readonly Value[] }
  | { readonly type: 'module'; readonly name: string }
  | { readonly type: 'record'; readonly name: string; readonly fields: RecordFields }
  | {
      readonly type: 'command';
      readonly verb: string;
      readonly args: readonly CommandArg[];
      readonly span: Span;
    };

/**
 * The one-time iterators (enumerate, zip, reversed). They hold their items up front, and Check lets them be used only
 * where they are made, so no program can read one twice. `name` is the Python type name that error messages print.
 */
export type IteratorName =
  'enumerate' | 'zip' | 'reversed' | 'list_reverseiterator' | 'range_iterator';

/** A dict key is a str or an int (PB-136); JavaScript's Map keeps `1` and `"1"` apart and remembers insertion order. */
export type DictKey = string | number;
export type DictEntries = ReadonlyMap<DictKey, Value>;
export type ViewKind = 'keys' | 'values' | 'items';

/**
 * A host record's fields (SPEC.md section 2). Read-only: the VM has no store into a record, and only the host builds one
 * (S3-1). Its fields are keyed by snake_case name, so `ship.energy` is a plain map lookup.
 */
export type RecordFields = ReadonlyMap<string, Value>;
export type RecordValue = Extract<Value, { readonly type: 'record' }>;

/**
 * A def. `home` is set for the helper library (S3-4): its body reads the library's own names, not the script's, so a
 * script's global of the same name cannot change what a helper does (PB-144).
 */
export interface FunctionValue {
  readonly type: 'function';
  readonly definition: FunctionDefNode;
  readonly home?: 'pybot';
  readonly defaults?: ReadonlyMap<string, Value>;
}

/** A lambda expression value with pre-evaluated defaults and a read-only snapshot of captured locals. */
export interface LambdaValue {
  readonly type: 'lambda';
  readonly node: LambdaNode;
  readonly defaults: ReadonlyMap<string, Value>;
  readonly closure: ReadonlyMap<string, Value>;
}

export const NONE: Value = Object.freeze({ type: 'None' });

/** A host record: frozen, with read-only fields. Built only by src/pybot/host from an observation. */
export function recordValue(name: string, fields: RecordFields): Value {
  return Object.freeze({ type: 'record', name, fields });
}

/** A player verb called in a script: data only. The planner in src/pybot/host turns it into engine actions after the run. */
export function commandValue(verb: string, args: readonly CommandArg[], span: Span): Value {
  return Object.freeze({ type: 'command', verb, args, span });
}

export function boolValue(value: boolean): Value {
  return { type: 'bool', value };
}

/** Adding 0 turns -0 into 0: Python's int has no negative zero, and float(-0) would otherwise print as -0.0. */
export function intValue(value: number): Value {
  return { type: 'int', value: value + 0 };
}

export function floatValue(value: number): Value {
  return { type: 'float', value };
}

export function strValue(value: string): Value {
  return { type: 'str', value };
}

export function listValue(items: readonly Value[]): Value {
  return { type: 'list', items };
}

export function tupleValue(items: readonly Value[]): Value {
  return { type: 'tuple', items };
}

export function dictValue(entries: DictEntries): Value {
  return { type: 'dict', entries };
}

/** A view is a snapshot of the dict it was made from: PyBot copies on update, so nothing can change it later. */
export function viewValue(kind: ViewKind, entries: DictEntries): Value {
  return { type: 'view', kind, entries };
}

export function rangeValue(start: number, stop: number, step: number): Value {
  return { type: 'range', start, stop, step };
}

export function iteratorValue(name: IteratorName, items: readonly Value[]): Value {
  return { type: 'iterator', name, items };
}

export function keyValue(key: DictKey): Value {
  return typeof key === 'string' ? strValue(key) : intValue(key);
}

/** The Python name of a value's type, as CPython's error messages print it. */
export function typeName(value: Value): string {
  if (value.type === 'view') {
    return `dict_${value.kind}`;
  }
  if (value.type === 'iterator') {
    return value.name;
  }
  if (value.type === 'record') {
    return value.name;
  }
  const names: Readonly<Record<Exclude<Value['type'], 'iterator' | 'record'>, string>> = {
    None: 'NoneType',
    bool: 'bool',
    int: 'int',
    float: 'float',
    str: 'str',
    list: 'list',
    tuple: 'tuple',
    dict: 'dict',
    view: 'dict_keys',
    function: 'function',
    lambda: 'function',
    builtin: 'builtin_function_or_method',
    range: 'range',
    module: 'module',
    command: 'Command',
  };
  return names[value.type];
}

/** Python truthiness: the falsy values are None, False, zero, the empty string and the empty collections. */
export function truthy(value: Value): boolean {
  return !isFalsy(value);
}

function isFalsy(value: Value): boolean {
  const numeric = numericOf(value);
  if (numeric !== undefined) {
    return numeric.value === 0;
  }
  if (value.type === 'str') {
    return value.value.length === 0;
  }
  if (value.type === 'list' || value.type === 'tuple') {
    return value.items.length === 0;
  }
  if (value.type === 'dict' || value.type === 'view') {
    return value.entries.size === 0;
  }
  if (value.type === 'range') {
    return rangeLength(value) === 0;
  }
  return value.type === 'None';
}

/** A number as arithmetic sees it: a bool counts as its int, an int or float keeps its own tag. */
export interface Numeric {
  readonly isFloat: boolean;
  readonly value: number;
}

export function numericOf(value: Value): Numeric | undefined {
  if (value.type === 'bool') {
    return { isFloat: false, value: value.value ? 1 : 0 };
  }
  if (value.type === 'int' || value.type === 'float') {
    return { isFloat: value.type === 'float', value: value.value };
  }
  return undefined;
}

/** An int result is legal only inside +/-(2^53 - 1) (PB-045): integers are checked doubles. */
export function isIntInRange(value: number): boolean {
  return Number.isSafeInteger(value);
}
