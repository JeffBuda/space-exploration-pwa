import { lookup } from '../../lib/records';
import type { Span } from '../ast/nodes';
import { DICT_METHODS } from './dictMethods';
import { errorAt } from './errors';
import { PYTHON_NAMES } from './knownMethods';
import { LIST_METHODS } from './listMethods';
import type { Method, MethodResult } from './methodTypes';
import { fail, ok, type Outcome } from './outcome';
import { recordMethodOf } from './recordMethods';
import { STR_METHODS } from './stringMethods';
import { typeName, type Value } from './values';

/** A method with its receiver already chosen: arguments in, a result out. */
export type BoundMethod = (args: readonly Value[], span: Span) => Outcome<MethodResult>;

function missing(receiver: Value, name: string, span: Span): Outcome<never> {
  const type = typeName(receiver);
  const python = lookup(PYTHON_NAMES, type)?.includes(name) === true;
  return python
    ? fail(errorAt('NotYetSupported', `PyBot does not run ${type}.${name}() yet`, span))
    : fail(errorAt('AttributeError', `'${type}' object has no attribute '${name}'`, span));
}

function bind<Receiver extends Value>(
  table: Readonly<Record<string, Method<Receiver>>>,
  receiver: Receiver,
  name: string
): BoundMethod | undefined {
  const method = lookup(table, name);
  return method === undefined ? undefined : (args, span) => method(receiver, args, span);
}

function tableFor(receiver: Value, name: string): BoundMethod | undefined {
  if (receiver.type === 'str') {
    return bind(STR_METHODS, receiver, name);
  }
  if (receiver.type === 'list') {
    return bind(LIST_METHODS, receiver, name);
  }
  if (receiver.type === 'dict') {
    return bind(DICT_METHODS, receiver, name);
  }
  if (receiver.type === 'record') {
    const method = recordMethodOf(receiver, name);
    return method === undefined ? undefined : (args, span) => method(receiver, args, span);
  }
  return undefined;
}

/**
 * Finds `receiver.name` before any argument is evaluated, so a missing method is raised first, as in CPython. A method
 * that changes its receiver in Python reports the new receiver as `updated` when it is called.
 */
export function findMethod(receiver: Value, name: string, span: Span): Outcome<BoundMethod> {
  const method = tableFor(receiver, name);
  return method === undefined ? missing(receiver, name, span) : ok(method);
}
