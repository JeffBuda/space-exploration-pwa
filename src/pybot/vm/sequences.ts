import type { Span } from '../ast/nodes';
import { errorAt } from './errors';
import { fail, ok, type Outcome } from './outcome';
import { repeatedTooBig } from './sizes';
import { listValue, numericOf, strValue, tupleValue, typeName, type Value } from './values';

type Sequence = Extract<Value, { readonly type: 'str' | 'list' | 'tuple' }>;

export function isSequence(value: Value): value is Sequence {
  return value.type === 'str' || value.type === 'list' || value.type === 'tuple';
}

/** `left + right` for two strings, two lists or two tuples; any other pairing is TypeError as in CPython. */
export function concatenate(left: Sequence, right: Value, span: Span): Outcome<Value> {
  if (left.type === 'str' && right.type === 'str') {
    return ok(strValue(left.value + right.value));
  }
  if (left.type === 'list' && right.type === 'list') {
    return ok(listValue([...left.items, ...right.items]));
  }
  if (left.type === 'tuple' && right.type === 'tuple') {
    return ok(tupleValue([...left.items, ...right.items]));
  }
  const name = typeName(left);
  return fail(
    errorAt('TypeError', `can only concatenate ${name} (not "${typeName(right)}") to ${name}`, span)
  );
}

function lengthOf(sequence: Sequence): number {
  return sequence.type === 'str' ? sequence.value.length : sequence.items.length;
}

function repeated(sequence: Sequence, count: number): Value {
  if (count <= 0 || lengthOf(sequence) === 0) {
    return sequence.type === 'str' ? strValue('') : { type: sequence.type, items: [] };
  }
  if (sequence.type === 'str') {
    return strValue(sequence.value.repeat(count));
  }
  const items = Array.from({ length: count }, () => sequence.items).flat();
  return sequence.type === 'list' ? listValue(items) : tupleValue(items);
}

/** `sequence * count` (or `count * sequence`): the count must be an int or bool, and the result must fit the caps. */
export function repeat(sequence: Sequence, count: Value, span: Span): Outcome<Value> {
  const times = numericOf(count);
  if (times === undefined || times.isFloat) {
    const message = `can't multiply sequence by non-int of type '${typeName(count)}'`;
    return fail(errorAt('TypeError', message, span));
  }
  if (repeatedTooBig(lengthOf(sequence), times.value, sequence.type === 'str')) {
    return fail(
      errorAt('MemoryLimit', 'the repeated sequence would be larger than PyBot allows', span)
    );
  }
  return ok(repeated(sequence, times.value));
}
