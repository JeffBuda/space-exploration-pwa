import type { FunctionDefNode, ParamNode } from '../ast/nodes';
import { diagnostic, type Diagnostic } from './diagnostic';
import { checkStore } from './resolve';

/** Decorators are refused (LANGUAGE.md section 2), so the decorator expressions themselves are not checked. */
export function decoratorDiagnostics(definition: FunctionDefNode): readonly Diagnostic[] {
  return definition.decorators.map((decorator) =>
    diagnostic('unsupported.decorator', decorator.span)
  );
}

/** A parameter has no default (L1), is not a host name (PB-144) and is given once. */
export function parameterDiagnostics(definition: FunctionDefNode): readonly Diagnostic[] {
  return definition.params.flatMap((param, index): readonly Diagnostic[] => [
    ...defaultDiagnostics(param),
    ...checkStore(param.name, param.span),
    ...duplicateDiagnostics(param, index, definition.params),
  ]);
}

function defaultDiagnostics(param: ParamNode): readonly Diagnostic[] {
  return param.default === null ? [] : [diagnostic('unsupported.default_argument', param.span)];
}

function duplicateDiagnostics(
  param: ParamNode,
  index: number,
  params: readonly ParamNode[]
): readonly Diagnostic[] {
  const firstIndex = params.findIndex((other) => other.name === param.name);
  return firstIndex === index ? [] : [diagnostic('parameter.duplicate', param.span, param.name)];
}
