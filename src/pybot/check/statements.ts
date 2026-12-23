import type { ForNode, FunctionDefNode, Statement, WhileNode } from '../ast/nodes';
import { checkAssign } from './assignments';
import { bodyContext, type Context, loopContext } from './context';
import { diagnostic, type Diagnostic } from './diagnostic';
import { checkExpression } from './expressions';
import { decoratorDiagnostics, defParameterDiagnostics } from './definitions';
import { importDiagnostics } from './imports';
import { isAugmentedV1, augmentedSymbol } from './operators';
import { checkStore } from './resolve';
import { checkTarget } from './targets';
import { functionScope, localAssignmentMap } from './scope';
import { unsupportedDiagnostic } from './unsupported';
import { definitionAnnotationDiagnostics } from './annotations';

type StatementRule = (statement: Statement, context: Context) => readonly Diagnostic[] | undefined;

/** The kinds allowed at the top level (LANGUAGE.md section 2). Any other kind there is refused as a whole. */
const TOP_LEVEL_KINDS: readonly string[] = Object.freeze([
  'Assign',
  'Import',
  'ImportFrom',
  'FunctionDef',
  'Unsupported',
  'Invalid',
]);

const STATEMENT_RULES: readonly StatementRule[] = Object.freeze<readonly StatementRule[]>([
  expressionRule,
  returnRule,
  keywordRule,
  assignRule,
  augAssignRule,
  ifRule,
  whileRule,
  forRule,
  functionRule,
  importRule,
  refusalRule,
]);

export function checkStatements(
  statements: readonly Statement[],
  context: Context
): readonly Diagnostic[] {
  return statements.flatMap((statement) => checkStatement(statement, context));
}

export function checkStatement(statement: Statement, context: Context): readonly Diagnostic[] {
  if (context.locals === undefined && !TOP_LEVEL_KINDS.includes(statement.kind)) {
    return [diagnostic('top_level.not_allowed', statement.span)];
  }
  const found = STATEMENT_RULES.reduce<readonly Diagnostic[] | undefined>(
    (result, rule) => result ?? rule(statement, context),
    undefined
  );
  return found ?? [];
}

function expressionRule(statement: Statement, context: Context): readonly Diagnostic[] | undefined {
  return statement.kind === 'Expr' ? checkExpression(statement.value, context) : undefined;
}

function returnRule(statement: Statement, context: Context): readonly Diagnostic[] | undefined {
  if (statement.kind !== 'Return') {
    return undefined;
  }
  return statement.value === null ? [] : checkExpression(statement.value, context);
}

function keywordRule(statement: Statement, context: Context): readonly Diagnostic[] | undefined {
  if (statement.kind === 'Pass') {
    return [];
  }
  if (statement.kind === 'Break') {
    return context.inLoop ? [] : [diagnostic('control.break_outside_loop', statement.span)];
  }
  if (statement.kind === 'Continue') {
    return context.inLoop ? [] : [diagnostic('control.continue_outside_loop', statement.span)];
  }
  return undefined;
}

function assignRule(statement: Statement, context: Context): readonly Diagnostic[] | undefined {
  return statement.kind === 'Assign' ? checkAssign(statement, context) : undefined;
}

/** Augmented assignment binds its target (so the name is local in a def) and runs only the v1 operators. */
function augAssignRule(statement: Statement, context: Context): readonly Diagnostic[] | undefined {
  if (statement.kind !== 'AugAssign') {
    return undefined;
  }
  if (!isAugmentedV1(statement.op)) {
    return [diagnostic('unsupported.operator', statement.span, augmentedSymbol(statement.op))];
  }
  return [...checkTarget(statement.target, context), ...checkExpression(statement.value, context)];
}

function ifRule(statement: Statement, context: Context): readonly Diagnostic[] | undefined {
  if (statement.kind !== 'If') {
    return undefined;
  }
  return [
    ...checkExpression(statement.test, context),
    ...checkStatements(statement.body, context),
    ...checkStatements(statement.orelse, context),
  ];
}

function whileRule(statement: Statement, context: Context): readonly Diagnostic[] | undefined {
  if (statement.kind !== 'While') {
    return undefined;
  }
  return loopDiagnostics(statement, context, checkExpression(statement.test, context));
}

function forRule(statement: Statement, context: Context): readonly Diagnostic[] | undefined {
  if (statement.kind !== 'For') {
    return undefined;
  }
  const header = [
    ...checkTarget(statement.target, context),
    ...checkExpression(statement.iter, context, 'consumed'),
  ];
  return loopDiagnostics(statement, context, header);
}

/** A loop with an else is refused as a whole; a plain loop checks its header and its body. */
function loopDiagnostics(
  loop: WhileNode | ForNode,
  context: Context,
  header: readonly Diagnostic[]
): readonly Diagnostic[] {
  if (loop.orelse.length > 0) {
    return [diagnostic('unsupported.loop_else', loop.span)];
  }
  return [...header, ...checkStatements(loop.body, loopContext(context))];
}

function functionRule(statement: Statement, context: Context): readonly Diagnostic[] | undefined {
  if (statement.kind !== 'FunctionDef') {
    return undefined;
  }
  return context.locals === undefined
    ? checkDefinition(statement, context)
    : [diagnostic('unsupported.nested_def', statement.span)];
}

function checkDefinition(definition: FunctionDefNode, context: Context): readonly Diagnostic[] {
  const scope = functionScope(definition);
  const body = bodyContext(
    context.names,
    new Set(scope.locals),
    localAssignmentMap(definition.body)
  );
  return [
    ...decoratorDiagnostics(definition),
    ...checkStore(definition.name, definition.span),
    ...defParameterDiagnostics(definition, context, checkExpression),
    ...definitionAnnotationDiagnostics(definition, context),
    ...checkStatements(definition.body, body),
  ];
}

function importRule(statement: Statement, context: Context): readonly Diagnostic[] | undefined {
  return statement.kind === 'Import' || statement.kind === 'ImportFrom'
    ? importDiagnostics(statement, context)
    : undefined;
}

function refusalRule(statement: Statement): readonly Diagnostic[] | undefined {
  if (statement.kind === 'Unsupported') {
    return [unsupportedDiagnostic(statement.construct, statement.span)];
  }
  if (statement.kind === 'Invalid') {
    return [diagnostic(statement.code, statement.span)];
  }
  return undefined;
}
