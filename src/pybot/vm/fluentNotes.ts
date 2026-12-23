import type { Span } from '../ast/nodes';
import type { CallArgs } from './arguments';
import { errorAt } from './errors';
import {
  bindNotesArgs,
  requireFiniteNumber,
  requireKey,
  resolveIncrementSum,
  strictNumericOf,
  type StrictNumber,
} from './fluentNotesArgs';
import { storeMemory } from './memory';
import { fail, ok, type Outcome } from './outcome';
import { done, failure, type Step, type VmState } from './state';
import { boolValue, dictValue, intValue, NONE, typeName, type DictKey, type Value } from './values';

const NOTES_PREFIX = 'pybot.fluent.v1.notes.';

export function isFluentNotesFn(name: string): boolean {
  return name.startsWith(NOTES_PREFIX);
}

function memoryEntries(state: VmState): readonly (readonly [DictKey, Value])[] {
  return state.memory.type === 'dict' ? [...state.memory.entries] : [];
}

function readExisting(state: VmState, key: string): Value | undefined {
  return state.memory.type === 'dict' ? state.memory.entries.get(key) : undefined;
}

function writeEntry(state: VmState, key: string, value: Value, span: Span): Step<null> {
  const entries = memoryEntries(state).filter(
    ([existing]: readonly [DictKey, Value]) => existing !== key
  );
  const nextDict = dictValue(new Map<DictKey, Value>([...entries, [key, value]]));
  return storeMemory(state, nextDict, span);
}

function callNotesRead(state: VmState, callArgs: CallArgs, span: Span): Step<Value> {
  const bound = bindNotesArgs(
    { fnName: 'read', names: ['key', 'default'], required: 1 },
    callArgs,
    span
  );
  if (!bound.ok) {
    return failure(state, bound.error);
  }
  const key = requireKey('read', bound.value.get('key'), span);
  if (!key.ok) {
    return failure(state, key.error);
  }
  const fallback = bound.value.get('default') ?? NONE;
  return done(state, readExisting(state, key.value) ?? fallback);
}

function callNotesWrite(state: VmState, callArgs: CallArgs, span: Span): Step<Value> {
  const bound = bindNotesArgs(
    { fnName: 'write', names: ['key', 'value'], required: 2 },
    callArgs,
    span
  );
  if (!bound.ok) {
    return failure(state, bound.error);
  }
  const key = requireKey('write', bound.value.get('key'), span);
  if (!key.ok) {
    return failure(state, key.error);
  }
  const stored = writeEntry(state, key.value, bound.value.get('value') ?? NONE, span);
  return stored.ok ? done(stored.state, NONE) : stored;
}

function callNotesDelete(state: VmState, callArgs: CallArgs, span: Span): Step<Value> {
  const bound = bindNotesArgs({ fnName: 'delete', names: ['key'], required: 1 }, callArgs, span);
  if (!bound.ok) {
    return failure(state, bound.error);
  }
  const key = requireKey('delete', bound.value.get('key'), span);
  if (!key.ok) {
    return failure(state, key.error);
  }
  if (readExisting(state, key.value) === undefined) {
    return done(state, boolValue(false));
  }
  const remaining = memoryEntries(state).filter(
    ([existing]: readonly [DictKey, Value]) => existing !== key.value
  );
  const stored = storeMemory(state, dictValue(new Map<DictKey, Value>(remaining)), span);
  return stored.ok ? done(stored.state, boolValue(true)) : stored;
}

function callNotesWriteIfMax(state: VmState, callArgs: CallArgs, span: Span): Step<Value> {
  const bound = bindNotesArgs(
    { fnName: 'write_if_max', names: ['key', 'candidate'], required: 2 },
    callArgs,
    span
  );
  if (!bound.ok) {
    return failure(state, bound.error);
  }
  const key = requireKey('write_if_max', bound.value.get('key'), span);
  if (!key.ok) {
    return failure(state, key.error);
  }
  const rawCandidate = bound.value.get('candidate') ?? NONE;
  const candidate = requireFiniteNumber('write_if_max', 'candidate', rawCandidate, span);
  if (!candidate.ok) {
    return failure(state, candidate.error);
  }
  const current = strictNumericOf(readExisting(state, key.value));
  if (current !== undefined && candidate.value.value <= current.value) {
    return done(state, boolValue(false));
  }
  const stored = writeEntry(state, key.value, rawCandidate, span);
  return stored.ok ? done(stored.state, boolValue(true)) : stored;
}

function readIncrementBaseline(state: VmState, key: string, span: Span): Outcome<StrictNumber> {
  const existing = readExisting(state, key);
  if (existing === undefined || existing.type === 'None') {
    return ok({ isFloat: false, value: 0 });
  }
  const numeric = strictNumericOf(existing);
  return numeric === undefined
    ? fail(
        errorAt(
          'TypeError',
          `increment() cannot add to non-numeric memory key '${key}' (${typeName(existing)})`,
          span
        )
      )
    : ok(numeric);
}

function callNotesIncrement(state: VmState, callArgs: CallArgs, span: Span): Step<Value> {
  const bound = bindNotesArgs(
    { fnName: 'increment', names: ['key', 'amount'], required: 1 },
    callArgs,
    span
  );
  if (!bound.ok) {
    return failure(state, bound.error);
  }
  const key = requireKey('increment', bound.value.get('key'), span);
  if (!key.ok) {
    return failure(state, key.error);
  }
  const delta = requireFiniteNumber(
    'increment',
    'amount',
    bound.value.get('amount') ?? intValue(1),
    span
  );
  if (!delta.ok) {
    return failure(state, delta.error);
  }
  const baseline = readIncrementBaseline(state, key.value, span);
  if (!baseline.ok) {
    return failure(state, baseline.error);
  }
  const nextVal = resolveIncrementSum(baseline.value, delta.value, span);
  if (!nextVal.ok) {
    return failure(state, nextVal.error);
  }
  const stored = writeEntry(state, key.value, nextVal.value, span);
  return stored.ok ? done(stored.state, nextVal.value) : stored;
}

/** Dispatches a `pybot.fluent.v1.notes.*` call with positional and keyword argument support. */
export function callFluentNotes(
  state: VmState,
  name: string,
  callArgs: CallArgs,
  span: Span
): Step<Value> {
  const member = name.slice(NOTES_PREFIX.length);
  if (member === 'read') return callNotesRead(state, callArgs, span);
  if (member === 'write') return callNotesWrite(state, callArgs, span);
  if (member === 'delete') return callNotesDelete(state, callArgs, span);
  if (member === 'write_if_max') return callNotesWriteIfMax(state, callArgs, span);
  if (member === 'increment') return callNotesIncrement(state, callArgs, span);
  return failure(state, errorAt('NameError', `name '${name}' is not defined`, span));
}
