import type {
  AliasNode,
  BinaryOperator,
  Expression,
  ModuleNode,
  ParamNode,
  Span,
  Statement,
} from '../ast/nodes';
import { asStore, invalid, storeAll, unsupported } from './exprBuilders';

/** Drops the blank-line placeholders (null) from a list of parsed items. */
export function compact(items: readonly (Statement | null)[]): readonly Statement[] {
  return items.filter((item): item is Statement => item !== null);
}

export function module(items: readonly (Statement | null)[], span: Span): ModuleNode {
  return { kind: 'Module', body: compact(items), span };
}

/** A line of `;`-separated statements is one node with the statements as children (no node for a trailing `;`). */
export function simpleLine(statements: readonly Statement[], span: Span): Statement {
  return statements.length === 1 ? statements[0] : unsupported('semicolon', statements, span);
}

export function exprStatement(value: Expression, span: Span): Statement {
  return { kind: 'Expr', value, span };
}

export function assign(targets: readonly Expression[], value: Expression, span: Span): Statement {
  const stored = storeAll(targets);
  return stored === undefined
    ? invalid('syntax', span)
    : { kind: 'Assign', targets: stored, value, span };
}

const AUGMENTABLE: readonly string[] = Object.freeze(['Name', 'Attribute', 'Subscript']);

export function augAssign(
  target: Expression,
  op: BinaryOperator,
  value: Expression,
  span: Span
): Statement {
  const stored = asStore(target);
  return stored !== undefined && AUGMENTABLE.includes(stored.kind)
    ? { kind: 'AugAssign', target: stored, op, value, span }
    : invalid('syntax', span);
}

export function keyword(kind: 'Pass' | 'Break' | 'Continue', span: Span): Statement {
  return { kind, span };
}

export function returnStatement(value: Expression | null, span: Span): Statement {
  return { kind: 'Return', value, span };
}

export function ifStatement(
  test: Expression,
  body: readonly Statement[],
  orelse: readonly Statement[],
  span: Span
): Statement {
  return { kind: 'If', test, body, orelse, span };
}

export function whileStatement(
  test: Expression,
  body: readonly Statement[],
  orelse: readonly Statement[],
  span: Span
): Statement {
  return { kind: 'While', test, body, orelse, span };
}

/** The loop header: the target (stored on the For node) and the iterable. */
interface ForHeader {
  readonly target: Expression;
  readonly iter: Expression;
}

export function forStatement(
  header: ForHeader,
  body: readonly Statement[],
  orelse: readonly Statement[],
  span: Span
): Statement {
  const stored = asStore(header.target);
  return stored === undefined
    ? invalid('syntax', span)
    : { kind: 'For', target: stored, iter: header.iter, body, orelse, span };
}

export function param(
  name: string,
  annotation: Expression | null,
  defaultValue: Expression | null,
  span: Span
): ParamNode {
  return { kind: 'arg', name, annotation, default: defaultValue, span };
}

/** A def's parameters and `->` return annotation (null when it has none). */
export interface Signature {
  readonly params: readonly ParamNode[];
  readonly returns: Expression | null;
}

export function functionDef(
  name: string,
  signature: Signature,
  body: readonly Statement[],
  span: Span
): Statement {
  return { kind: 'FunctionDef', name, decorators: [], ...signature, body, span };
}

/** Attaches decorators to a def; any other statement is returned unchanged. */
export function decorate(statement: Statement, decorators: readonly Expression[]): Statement {
  return statement.kind === 'FunctionDef' ? { ...statement, decorators } : statement;
}

export function alias(name: string, asname: string | null, span: Span): AliasNode {
  return { kind: 'alias', name, asname, span };
}

export function importStatement(names: readonly AliasNode[], span: Span): Statement {
  return { kind: 'Import', names, span };
}

export function importFrom(
  moduleName: string | null,
  level: number,
  names: readonly AliasNode[],
  span: Span
): Statement {
  return { kind: 'ImportFrom', module: moduleName, names, level, span };
}
