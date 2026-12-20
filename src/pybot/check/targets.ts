import type { Expression } from '../ast/nodes';
import type { Context } from './context';
import { diagnostic, type Diagnostic } from './diagnostic';
import { checkExpression } from './expressions';
import { checkStore } from './resolve';

/**
 * The left side of an assignment: a plain name is bound, a tuple binds each part, an attribute is refused (its children
 * are not checked, one refusal per construct), and anything else is only read.
 */
export function checkTarget(target: Expression, context: Context): readonly Diagnostic[] {
  if (target.kind === 'Name') {
    return checkStore(target.id, target.span);
  }
  if (target.kind === 'Tuple' || target.kind === 'List') {
    return target.elts.flatMap((element) => checkTarget(element, context));
  }
  if (target.kind === 'Attribute') {
    return [diagnostic('assign.attribute', target.span, target.attr)];
  }
  return checkExpression(target, context);
}
