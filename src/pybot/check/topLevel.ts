import type { Expression, Span, Statement } from '../ast/nodes';
import type { Context } from './context';
import { diagnostic, type Diagnostic } from './diagnostic';
import { isEnumModule } from './enums';
import { canonicalModuleName } from './names';
import { boundNames } from './scope';

const MAIN = 'main';

/** The span of a script-wide refusal such as a missing main: the first character of the script. */
const ORIGIN: Span = Object.freeze({ line: 1, col: 1, endLine: 1, endCol: 1 });

/** Leaves a top-level value may be: a literal, or a refused form, which is reported where it stands. */
const CONSTANT_LEAVES: readonly string[] = Object.freeze(['Constant', 'Unsupported', 'Invalid']);

function isEnumConstant(expression: Expression, context?: Context): boolean {
  if (expression.kind !== 'Attribute' || context === undefined) {
    return false;
  }
  const modName = resolveAttrModule(expression.value, context);
  return modName !== undefined && isEnumModule(canonicalModuleName(modName));
}

function resolveAttrModule(expression: Expression, context: Context): string | undefined {
  if (expression.kind === 'Name') {
    return context.names.modules.get(expression.id);
  }
  if (expression.kind === 'Attribute') {
    const parent = resolveAttrModule(expression.value, context);
    return parent === undefined ? undefined : `${parent}.${expression.attr}`;
  }
  return undefined;
}

/** A top-level value made of literals, enum constants, containers of them, or a sign on a literal (PB-133). */
function isSignedLiteral(expression: Expression): boolean {
  return (
    expression.kind === 'UnaryOp' &&
    (expression.op === 'USub' || expression.op === 'UAdd') &&
    expression.operand.kind === 'Constant'
  );
}

export function isConstantShape(expression: Expression, context?: Context): boolean {
  if (
    CONSTANT_LEAVES.includes(expression.kind) ||
    isEnumConstant(expression, context) ||
    isSignedLiteral(expression)
  ) {
    return true;
  }
  if (expression.kind === 'Tuple' || expression.kind === 'List') {
    return expression.elts.every((item) => isConstantShape(item, context));
  }
  return (
    expression.kind === 'Dict' &&
    [...expression.keys, ...expression.values].every((item) => isConstantShape(item, context))
  );
}

/**
 * The entry point (LANGUAGE.md section 2, PB-133): the last top-level binding of main is a def with no parameters.
 */
export function mainShape(body: readonly Statement[]): readonly Diagnostic[] {
  const binding = lastMainBinding(body);
  if (binding === undefined) {
    return [diagnostic('main.missing', ORIGIN)];
  }
  if (binding.kind !== 'FunctionDef') {
    return [diagnostic('main.not_def', binding.span)];
  }
  return binding.params.length > 0 ? [diagnostic('main.parameters', binding.span)] : [];
}

function lastMainBinding(body: readonly Statement[]): Statement | undefined {
  return body.reduce<Statement | undefined>(
    (last, statement) => (boundNames([statement]).includes(MAIN) ? statement : last),
    undefined
  );
}
