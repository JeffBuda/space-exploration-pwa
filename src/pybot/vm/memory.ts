import type { Span } from '../ast/nodes';
import { PYBOT_LIMITS } from '../limits';
import { errorAt, type ErrorKind, type PyError } from './errors';
import { formatFloat } from './floatFormat';
import { done, failure, type Step, type VmState } from './state';
import { dictValue, typeName, type DictEntries, type DictKey, type Value } from './values';

const ZERO_SPAN: Span = Object.freeze({ line: 1, col: 1, endLine: 1, endCol: 1 });

/** A memory no run has written yet. A function, so no module-level mutable value exists. */
export function emptyMemory(): Value {
  return dictValue(new Map());
}

type Measure =
  { readonly ok: true; readonly bytes: number } | { readonly ok: false; readonly error: PyError };

interface Bound {
  readonly span: Span;
  /** Bytes this value may still take. A walk stops as soon as it passes this, so shared structure stays cheap. */
  readonly budget: number;
  readonly depth: number;
}

/**
 * The serialised size of a value as JSON text, in UTF-8 bytes, or the fault a value breaks: a MemoryTypeError for a kind
 * JSON cannot hold, a MemoryLimit for text past the budget or for nesting past maxNesting (PB-051, PB-142).
 * Every node takes at least one byte, so the walk visits no more nodes than the budget, however often a list shares
 * one item.
 */
export function measureMemory(
  value: Value,
  span: Span,
  budget = PYBOT_LIMITS.memoryBytes
): Measure {
  return measureAt(value, { span, budget, depth: 0 });
}

/** A store into memory: the whole new memory value must measure within the rules, or the store faults. */
export function storeMemory(state: VmState, value: Value, span: Span): Step<null> {
  const measured = measureMemory(value, span, state.limits.memoryBytes);
  return measured.ok ? done({ ...state, memory: value }, null) : failure(state, measured.error);
}

/** Exact UTF-8 JSON byte size of a valid memory value (0 if somehow non-serialisable). */
export function memoryByteSize(value: Value, span: Span = ZERO_SPAN): number {
  const measured = measureMemory(value, span, Number.MAX_SAFE_INTEGER);
  return measured.ok ? measured.bytes : 0;
}

function measureAt(value: Value, bound: Bound): Measure {
  if (bound.depth > PYBOT_LIMITS.maxNesting) {
    return refuse(
      bound,
      'MemoryLimit',
      `memory may nest at most ${PYBOT_LIMITS.maxNesting} levels`
    );
  }
  if (value.type === 'list') {
    return measureItems(value.items, bound, '[', ']');
  }
  if (value.type === 'dict') {
    return measureEntries(value.entries, bound);
  }
  return measureScalar(value, bound);
}

function measureScalar(value: Value, bound: Bound): Measure {
  if (value.type === 'None') {
    return within(4, bound);
  }
  if (value.type === 'bool') {
    return within(value.value ? 4 : 5, bound);
  }
  if (value.type === 'int') {
    return within(String(value.value).length, bound);
  }
  if (value.type === 'float') {
    return Number.isFinite(value.value)
      ? within(formatFloat(value.value).length, bound)
      : refuse(
          bound,
          'MemoryTypeError',
          `a float of ${formatFloat(value.value)} cannot be stored in memory, because JSON has no nan or inf`
        );
  }
  if (value.type === 'str') {
    return within(textBytes(JSON.stringify(value.value)), bound);
  }
  return refuse(
    bound,
    'MemoryTypeError',
    `a ${typeName(value)} cannot be stored in memory; memory holds only None, bool, int, float, str, list and dict`
  );
}

function measureItems(items: readonly Value[], bound: Bound, open: string, close: string): Measure {
  const start = within(open.length + close.length, bound);
  return items.reduce<Measure>((acc, item, index) => {
    const separator = index === 0 ? 0 : 1;
    const child = acc.ok ? measureAt(item, childBound(bound, acc, separator)) : acc;
    return child.ok && acc.ok ? { ok: true, bytes: acc.bytes + separator + child.bytes } : child;
  }, start);
}

function measureEntries(entries: DictEntries, bound: Bound): Measure {
  const start = within(2, bound);
  const pairs: readonly (readonly [DictKey, Value])[] = [...entries];
  return pairs.reduce<Measure>((acc, [key, item], index) => {
    const separator = index === 0 ? 0 : 1;
    if (typeof key !== 'string') {
      return acc.ok
        ? refuse(bound, 'MemoryTypeError', `memory keys must be str, not the int ${key}`)
        : acc;
    }
    const keyBytes = textBytes(JSON.stringify(key)) + 1;
    const child = acc.ok ? measureAt(item, childBound(bound, acc, separator + keyBytes)) : acc;
    return child.ok && acc.ok
      ? { ok: true, bytes: acc.bytes + separator + keyBytes + child.bytes }
      : child;
  }, start);
}

function childBound(bound: Bound, used: { readonly bytes: number }, taken: number): Bound {
  return { span: bound.span, budget: bound.budget - used.bytes - taken, depth: bound.depth + 1 };
}

function within(bytes: number, bound: Bound): Measure {
  return bytes <= bound.budget
    ? { ok: true, bytes }
    : refuse(bound, 'MemoryLimit', `memory would be larger than ${PYBOT_LIMITS.memoryBytes} bytes`);
}

function refuse(
  bound: Bound,
  kind: ErrorKind,
  message: string
): { readonly ok: false; readonly error: PyError } {
  return { ok: false, error: errorAt(kind, message, bound.span) };
}

function textBytes(text: string): number {
  return new TextEncoder().encode(text).length;
}
