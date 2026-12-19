import type { Expression, Span, Statement } from '../ast/nodes';
import { diagnostic, type Diagnostic } from './diagnostic';
import { boundNames } from './scope';

const MAIN = 'main';

/** The span of a script-wide refusal such as a missing main: the first character of the script. */
const ORIGIN: Span = Object.freeze({ line: 1, col: 1, endLine: 1, endCol: 1 });

/** Leaves a top-level value may be: a literal, or a refused form, which is reported where it stands. */
const CONSTANT_LEAVES: readonly string[] = Object.freeze(['Constant', 'Unsupported', 'Invalid']);

/** A top-level value made of literals, containers of them, or a sign on a literal (PB-133). */
export function isConstantShape(expression: Expression): boolean {
  if (CONSTANT_LEAVES.includes(expression.kind)) {
    return true;
  }
  if (expression.kind === 'UnaryOp') {
    return (
      (expression.op === 'USub' || expression.op === 'UAdd') &&
      expression.operand.kind === 'Constant'
    );
  }
  if (expression.kind === 'Tuple' || expression.kind === 'List') {
    return expression.elts.every(isConstantShape);
  }
  return (
    expression.kind === 'Dict' && [...expression.keys, ...expression.values].every(isConstantShape)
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
