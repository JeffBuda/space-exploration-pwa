import type {
  AttributeNode,
  DictNode,
  Expression,
  SequenceNode,
  SubscriptNode,
} from '../ast/nodes';
import { errorAt } from './errors';
import { isStateMember, moduleMember } from './modules';
import { findMethod } from './methods';
import { resolveStateValue } from './scope';
import { dictKeyOf } from './dicts';
import { evalAll } from './evaluation';
import { getItem } from './indexing';
import { allocate } from './meter';
import { done, failure, type Step, type VmState } from './state';
import { collect, ok } from './outcome';
import { dictValue, listValue, tupleValue, type RecordValue, type Value } from './values';

/** A list or tuple display: `[a, b]` and `(a, b)`. It costs one allocation. */
export function evalSequence(state: VmState, node: SequenceNode): Step<Value> {
  const allocated = allocate(state, node.span);
  if (!allocated.ok) {
    return allocated;
  }
  const items = evalAll(allocated.state, node.elts);
  if (!items.ok) {
    return items;
  }
  const build = node.kind === 'List' ? listValue : tupleValue;
  return done(items.state, build(items.value));
}

/**
 * A dict display. Keys and values are evaluated in source order, and only then are the keys checked, so a bad key
 * raises after the values were evaluated, as in CPython. A repeated key keeps its first place and its last value.
 */
export function evalDict(state: VmState, node: DictNode): Step<Value> {
  const allocated = allocate(state, node.span);
  if (!allocated.ok) {
    return allocated;
  }
  const parts = evalAll(
    allocated.state,
    node.keys.flatMap((key, index): readonly Expression[] => [key, node.values[index]])
  );
  if (!parts.ok) {
    return parts;
  }
  const entries = collect(
    node.keys.map((key, index) => {
      const name = dictKeyOf(parts.value[2 * index], key.span);
      return name.ok ? ok([name.value, parts.value[2 * index + 1]] as const) : name;
    })
  );
  return entries.ok
    ? done(parts.state, dictValue(new Map(entries.value)))
    : failure(parts.state, entries.error);
}

/** `container[index]`. */
export function evalSubscript(state: VmState, node: SubscriptNode): Step<Value> {
  const container = state.evaluate(state, node.value);
  if (!container.ok) {
    return container;
  }
  const index = state.evaluate(container.state, node.slice);
  if (!index.ok) {
    return index;
  }
  const item = getItem(container.value, index.value, node.span);
  return item.ok ? done(index.state, item.value) : failure(index.state, item.error);
}

/**
 * `value.name` read without a call. A module's member is its value, a function or a constant. PyBot holds no bound
 * methods, so a real method is refused; any other name is Python's AttributeError.
 */
export function evalAttribute(state: VmState, node: AttributeNode): Step<Value> {
  const target = state.evaluate(state, node.value);
  if (!target.ok) {
    return target;
  }
  if (target.value.type === 'module') {
    return moduleAttribute(target.state, target.value.name, node);
  }
  if (target.value.type === 'record') {
    return recordField(target.state, target.value, node);
  }
  const method = findMethod(target.value, node.attr, node.span);
  if (!method.ok) {
    return failure(target.state, method.error);
  }
  const message = `PyBot cannot hold the method '${node.attr}' in a name; call it directly`;
  return failure(target.state, errorAt('NotYetSupported', message, node.span));
}

/** A host record's field: read-only, and any other name is an AttributeError (PB-147: only real fields exist). */
function recordField(state: VmState, record: RecordValue, node: AttributeNode): Step<Value> {
  const field = record.fields.get(node.attr);
  return field === undefined
    ? failure(
        state,
        errorAt(
          'AttributeError',
          `'${record.name}' object has no attribute '${node.attr}'`,
          node.span
        )
      )
    : done(state, field);
}

function moduleAttribute(state: VmState, module: string, node: AttributeNode): Step<Value> {
  if (isStateMember(module, node.attr)) {
    return resolveStateValue(state, node.attr, node.span);
  }
  const member = moduleMember(module, node.attr);
  return member === undefined
    ? failure(
        state,
        errorAt('AttributeError', `module '${module}' has no attribute '${node.attr}'`, node.span)
      )
    : done(state, member);
}
