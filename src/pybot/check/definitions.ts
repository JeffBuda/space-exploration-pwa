import type { FunctionDefNode, ParamNode } from '../ast/nodes';
import type { Context } from './context';
import { diagnostic, type Diagnostic } from './diagnostic';
import { checkStore } from './resolve';

/** Decorators are refused (LANGUAGE.md section 2), so the decorator expressions themselves are not checked. */
export function decoratorDiagnostics(definition: FunctionDefNode): readonly Diagnostic[] {
  return definition.decorators.map((decorator) =>
    diagnostic('unsupported.decorator', decorator.span)
  );
}

/**
 * Validates parameter names and default ordering for both `def` and `lambda`: no reserved host names (PB-144),
 * no duplicate names, and non-default parameters cannot follow a parameter with a default value.
 */
export function parameterDiagnostics(
  params: readonly ParamNode[],
  checkDefault: (param: ParamNode) => readonly Diagnostic[]
): readonly Diagnostic[] {
  const firstDefault = params.findIndex((param) => param.default !== null);
  return params.flatMap((param, index): readonly Diagnostic[] => [
    ...defaultOrderDiagnostics(param, index, firstDefault),
    ...checkStore(param.name, param.span),
    ...duplicateDiagnostics(param, index, params),
    ...(param.default === null ? [] : checkDefault(param)),
  ]);
}

function defaultOrderDiagnostics(
  param: ParamNode,
  index: number,
  firstDefault: number
): readonly Diagnostic[] {
  return firstDefault !== -1 && index > firstDefault && param.default === null
    ? [diagnostic('parameter.default_order', param.span)]
    : [];
}

function duplicateDiagnostics(
  param: ParamNode,
  index: number,
  params: readonly ParamNode[]
): readonly Diagnostic[] {
  const firstIndex = params.findIndex((other) => other.name === param.name);
  return firstIndex === index ? [] : [diagnostic('parameter.duplicate', param.span, param.name)];
}

/** Convenience signature keeping `context` explicit when checking def parameters. */
export function defParameterDiagnostics(
  definition: FunctionDefNode,
  context: Context,
  checkExpr: (expr: NonNullable<ParamNode['default']>, ctx: Context) => readonly Diagnostic[]
): readonly Diagnostic[] {
  return parameterDiagnostics(definition.params, (param) =>
    param.default === null ? [] : checkExpr(param.default, context)
  );
}
