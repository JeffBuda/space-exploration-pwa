import type { Span } from '../ast/nodes';
import { diagnostic, type Diagnostic } from './diagnostic';
import type { Context } from './context';
import { ALWAYS_IN_SCOPE, importSuggestionOf, RESERVED_NAMES, UNAVAILABLE_BUILTINS } from './names';

/** True when a name read inside `context` already has a local or top-level binding. */
export function isBound(name: string, context: Context): boolean {
  return context.locals?.has(name) === true || context.names.bound.has(name);
}

/** Checks a read of `name`. Only allowed Python builtins are in scope without an explicit import or binding. */
export function checkLoad(name: string, span: Span, context: Context): readonly Diagnostic[] {
  if (isBound(name, context) || ALWAYS_IN_SCOPE.includes(name)) {
    return [];
  }
  const suggested = importSuggestionOf(name);
  if (suggested !== undefined) {
    return [diagnostic('name.helper_not_imported', span, name, suggested)];
  }
  const code = UNAVAILABLE_BUILTINS.includes(name) ? 'name.unavailable' : 'name.undefined';
  return [diagnostic(code, span, name)];
}

/** Checks an assignment to `name`: the host globals and verbs are reserved (PB-144). */
export function checkStore(name: string, span: Span): readonly Diagnostic[] {
  return RESERVED_NAMES.includes(name) ? [diagnostic('name.reserved', span, name)] : [];
}
