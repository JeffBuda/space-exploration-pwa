import type { Expression, FunctionDefNode, SubscriptNode } from '../ast/nodes';
import type { Context } from './context';
import { diagnostic, type Diagnostic } from './diagnostic';
import { lookup } from '../../lib/records';
import { ENUM_NAMES } from './enums';
import { checkExpression } from './expressions';

/** Builtin types an annotation may name. `list`, `dict` and `tuple` also take type arguments (see SUBSCRIPTABLE). */
const BUILTIN_TYPES: readonly string[] = Object.freeze([
  'int',
  'float',
  'str',
  'bool',
  'list',
  'dict',
  'tuple',
]);

/** The builtin generics and the number of type arguments each takes. */
const SUBSCRIPTABLE: Readonly<Record<string, (count: number) => boolean>> = Object.freeze({
  list: (count: number) => count === 1,
  dict: (count: number) => count === 2,
  tuple: (count: number) => count >= 1,
});

/**
 * Checks every annotation on a `def`: each parameter's `: type` and the `-> type` return. An annotation is never
 * evaluated, so it is checked here as a type: names must be imported (an enum such as `Element` needs its import),
 * and only `None`, a builtin or enum name, `|` unions and the builtin generics are accepted.
 */
export function definitionAnnotationDiagnostics(
  definition: FunctionDefNode,
  context: Context
): readonly Diagnostic[] {
  const parameterTypes = definition.params.flatMap((param) =>
    param.annotation === null ? [] : annotationDiagnostics(param.annotation, context)
  );
  return definition.returns === null
    ? parameterTypes
    : [...parameterTypes, ...annotationDiagnostics(definition.returns, context)];
}

function annotationDiagnostics(annotation: Expression, context: Context): readonly Diagnostic[] {
  if (annotation.kind === 'Name') {
    return isTypeName(annotation.id)
      ? checkExpression(annotation, context)
      : [notAType(annotation, annotation.id)];
  }
  if (annotation.kind === 'Subscript') {
    return subscriptDiagnostics(annotation, context);
  }
  if (annotation.kind === 'BinOp' && annotation.op === 'BitOr') {
    return [
      ...annotationDiagnostics(annotation.left, context),
      ...annotationDiagnostics(annotation.right, context),
    ];
  }
  if (annotation.kind === 'Constant' && annotation.literal.type === 'None') {
    return [];
  }
  return [notAType(annotation, 'This expression')];
}

function subscriptDiagnostics(annotation: SubscriptNode, context: Context): readonly Diagnostic[] {
  const head = annotation.value;
  const arityOk = head.kind === 'Name' ? lookup(SUBSCRIPTABLE, head.id) : undefined;
  if (head.kind !== 'Name' || arityOk === undefined) {
    return [notAType(annotation, 'This expression')];
  }
  const args = annotation.slice.kind === 'Tuple' ? annotation.slice.elts : [annotation.slice];
  if (!arityOk(args.length)) {
    return [notAType(annotation, `${head.id}[...]`)];
  }
  return args.flatMap((arg) => annotationDiagnostics(arg, context));
}

function isTypeName(name: string): boolean {
  return BUILTIN_TYPES.includes(name) || ENUM_NAMES.includes(name);
}

function notAType(node: Expression, subject: string): Diagnostic {
  return diagnostic('annotation.not_type', node.span, subject);
}
