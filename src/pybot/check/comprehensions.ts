import type { Expression, LambdaNode, ListCompNode } from '../ast/nodes';
import { childScopeContext, type Context } from './context';
import { parameterDiagnostics } from './definitions';
import { diagnostic, type Diagnostic } from './diagnostic';
import { checkStore } from './resolve';
import { freeLoadedNames, isAtOrAfter, targetNames } from './scope';

export type ExprChecker = (
  node: Expression,
  context: Context,
  use?: 'consumed' | 'kept'
) => readonly Diagnostic[];

interface CompCheckState {
  readonly ctx: Context;
  readonly diagnostics: readonly Diagnostic[];
}

function checkLambdaCapture(node: LambdaNode, context: Context): readonly Diagnostic[] {
  const enclosing = context.locals;
  if (enclosing === undefined) {
    return [];
  }
  const paramSet = new Set(node.params.map((param) => param.name));
  const captured = [...new Set(freeLoadedNames(node.body, paramSet))].filter((name) =>
    enclosing.has(name)
  );
  return captured.flatMap((name): readonly Diagnostic[] => {
    const writes = context.localAssignments?.get(name) ?? [];
    const unsafe = writes.some((write) => write.inLoop || isAtOrAfter(write.span, node.span));
    return unsafe ? [diagnostic('lambda.capture_reassigned', node.span, name)] : [];
  });
}

/** Validates a `lambda` expression: parameter rules, read-only enclosing captures, and body. */
export function checkLambda(
  node: LambdaNode,
  context: Context,
  checkExpr: ExprChecker
): readonly Diagnostic[] {
  const paramFaults = parameterDiagnostics(node.params, (param) =>
    param.default === null ? [] : checkExpr(param.default, context)
  );
  const bodyCtx = childScopeContext(
    context,
    node.params.map((param) => param.name)
  );
  return [...paramFaults, ...checkLambdaCapture(node, context), ...checkExpr(node.body, bodyCtx)];
}

function checkCompTarget(
  target: Expression,
  context: Context,
  checkExpr: ExprChecker
): readonly Diagnostic[] {
  if (target.kind === 'Name') {
    return checkStore(target.id, target.span);
  }
  if (target.kind === 'Tuple' || target.kind === 'List') {
    return target.elts.flatMap((element) => checkCompTarget(element, context, checkExpr));
  }
  if (target.kind === 'Attribute') {
    return [diagnostic('assign.attribute', target.span, target.attr)];
  }
  return checkExpr(target, context);
}

/** Validates a list comprehension: outermost iter in enclosing scope, isolated targets, filters, and elt. */
export function checkListComp(
  node: ListCompNode,
  context: Context,
  checkExpr: ExprChecker
): readonly Diagnostic[] {
  const start: CompCheckState = { ctx: context, diagnostics: [] };
  const after = node.generators.reduce<CompCheckState>((acc, clause): CompCheckState => {
    const iterDiags = checkExpr(clause.iter, acc.ctx, 'consumed');
    const targetDiags = checkCompTarget(clause.target, acc.ctx, checkExpr);
    const bound = targetNames(clause.target);
    const loopTargets = bound.map(
      (name): { readonly name: string; readonly span: typeof clause.span } => ({
        name,
        span: clause.span,
      })
    );
    const nextCtx = childScopeContext(acc.ctx, bound, loopTargets);
    const ifDiags = clause.ifs.flatMap((cond) => checkExpr(cond, nextCtx));
    return {
      ctx: nextCtx,
      diagnostics: [...acc.diagnostics, ...iterDiags, ...targetDiags, ...ifDiags],
    };
  }, start);
  return [...after.diagnostics, ...checkExpr(node.elt, after.ctx)];
}
