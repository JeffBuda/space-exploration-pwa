import type { Span } from '../ast/nodes';
import { dictKeyOf, withEntry, withoutEntry } from './dicts';
import { errorAt } from './errors';
import { arityError, mutated, plain, updates, type Method, type MethodResult } from './methodTypes';
import { fail, type Outcome } from './outcome';
import { mergePairs } from './pairs';
import { reprValue } from './repr';
import {
  dictValue,
  NONE,
  viewValue,
  type DictEntries,
  type DictKey,
  type Value,
  type ViewKind,
} from './values';

type DictValueOf = Extract<Value, { readonly type: 'dict' }>;
type DictMethod = Method<DictValueOf>;

function withArity(
  name: string,
  bounds: readonly [number, number],
  run: (entries: DictEntries, args: readonly Value[], span: Span) => Outcome<MethodResult>
): DictMethod {
  return (receiver, args, span) => {
    const wrong = arityError(`dict.${name}`, args.length, bounds, span);
    return wrong === undefined ? run(receiver.entries, args, span) : fail(wrong);
  };
}

/** Runs `run` with the hashable key of the first argument, or returns the fault that key raises. */
function withKey(
  args: readonly Value[],
  span: Span,
  run: (key: DictKey) => Outcome<MethodResult>
): Outcome<MethodResult> {
  const key = dictKeyOf(args[0], span);
  return key.ok ? run(key.value) : key;
}

const get = (): DictMethod =>
  withArity('get', [1, 2], (entries, args, span) =>
    withKey(args, span, (key) => plain(entries.get(key) ?? (args.length > 1 ? args[1] : NONE)))
  );

const view = (kind: ViewKind): DictMethod =>
  withArity(kind, [0, 0], (entries) => plain(viewValue(kind, entries)));

function missingKey(key: Value, span: Span): Outcome<never> {
  return fail(errorAt('KeyError', reprValue(key) ?? '', span));
}

function popKey(
  entries: DictEntries,
  args: readonly Value[],
  key: DictKey,
  span: Span
): Outcome<MethodResult> {
  const found = entries.get(key);
  if (found !== undefined) {
    return mutated(found, dictValue(withoutEntry(entries, key)));
  }
  return args.length > 1 ? plain(args[1]) : missingKey(args[0], span);
}

/** An empty dict answers `pop` before it hashes the key, so even an unhashable key is only a KeyError there. */
const pop = (): DictMethod =>
  withArity('pop', [1, 2], (entries, args, span) =>
    entries.size === 0
      ? popKey(entries, args, '', span)
      : withKey(args, span, (key) => popKey(entries, args, key, span))
  );

const setdefault = (): DictMethod =>
  withArity('setdefault', [1, 2], (entries, args, span) =>
    withKey(args, span, (key) => {
      const found = entries.get(key);
      if (found !== undefined) {
        return plain(found);
      }
      const fallback = args.length > 1 ? args[1] : NONE;
      return mutated(fallback, dictValue(withEntry(entries, key, fallback)));
    })
  );

const update = (): DictMethod =>
  withArity('update', [0, 1], (entries, args, span) => {
    if (args.length === 0) {
      return updates(dictValue(entries));
    }
    const merged = mergePairs(entries, args[0], span);
    return merged.ok ? updates(dictValue(merged.value)) : merged;
  });

/** The dict methods PyBot runs (PB-050), by Python name. */
export const DICT_METHODS: Readonly<Record<string, DictMethod>> = Object.freeze({
  get: get(),
  keys: view('keys'),
  values: view('values'),
  items: view('items'),
  pop: pop(),
  setdefault: setdefault(),
  update: update(),
});
