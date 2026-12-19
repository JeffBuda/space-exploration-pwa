import type { Span } from '../ast/nodes';
import { diagnostic, type Diagnostic } from './diagnostic';
import type { Context } from './context';
import { ALWAYS_IN_SCOPE, PYBOT_MEMBERS, RESERVED_NAMES, UNAVAILABLE_BUILTINS } from './names';

/** True when a name read inside `context` already has a binding, a host global, a verb or an allowed builtin. */
export function isBound(name: string, context: Context): boolean {
  return context.locals?.has(name) === true || context.names.bound.has(name);
}

/** Checks a read of `name`. Host globals, verbs and allowed builtins need no binding. */
export function checkLoad(name: string, span: Span, context: Context): readonly Diagnostic[] {
  if (isBound(name, context) || ALWAYS_IN_SCOPE.includes(name)) {
    return [];
  }
  return [diagnostic(failureCodeOf(name), span, name)];
}

/** Checks an assignment to `name`: the host globals and verbs are reserved (PB-144). */
export function checkStore(name: string, span: Span): readonly Diagnostic[] {
  return RESERVED_NAMES.includes(name) ? [diagnostic('name.reserved', span, name)] : [];
}

function failureCodeOf(
  name: string
): 'name.helper_not_imported' | 'name.unavailable' | 'name.undefined' {
  if (PYBOT_MEMBERS.includes(name)) {
    return 'name.helper_not_imported';
  }
  return UNAVAILABLE_BUILTINS.includes(name) ? 'name.unavailable' : 'name.undefined';
}
