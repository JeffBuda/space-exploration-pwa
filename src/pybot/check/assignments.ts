import type { AssignNode, Expression } from '../ast/nodes';
import type { Context } from './context';
import { diagnostic, type Diagnostic } from './diagnostic';
import { checkExpression } from './expressions';
import { checkTarget } from './targets';
import { isConstantShape } from './topLevel';

/**
 * An assignment in a def binds and reads. At the top level only a plain name bound to a constant is allowed
 * (LANGUAGE.md section 2, PB-133); anything else is refused as a whole, so its names are not checked.
 */
export function checkAssign(statement: AssignNode, context: Context): readonly Diagnostic[] {
  if (context.locals !== undefined) {
    return assignDiagnostics(statement, context);
  }
  if (!statement.targets.every(isNameTarget)) {
    return [diagnostic('top_level.not_allowed', statement.span)];
  }
  if (!isConstantShape(statement.value, context)) {
    return [diagnostic('top_level.not_constant', statement.span)];
  }
  return assignDiagnostics(statement, context);
}

function assignDiagnostics(statement: AssignNode, context: Context): readonly Diagnostic[] {
  const targets = statement.targets.flatMap((target) => checkTarget(target, context));
  return [...targets, ...checkExpression(statement.value, context)];
}

function isNameTarget(target: Expression): boolean {
  if (target.kind === 'Name') {
    return true;
  }
  return (target.kind === 'Tuple' || target.kind === 'List') && target.elts.every(isNameTarget);
}
