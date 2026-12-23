import { childrenOf } from '../../ast/children';
import type { ConstantNode, Expression, ForNode, Statement, SubscriptNode } from '../../ast/nodes';
import { isExpression } from '../expressions';
import { BINARY_SYMBOLS } from '../operators';
import type { Placed } from './model';

export function subexpressions(expression: Expression): readonly Expression[] {
  const extra = extraChildExpressions(expression);
  return [
    expression,
    ...childrenOf(expression).filter(isExpression).flatMap(subexpressions),
    ...extra.flatMap(subexpressions),
  ];
}

function extraChildExpressions(expression: Expression): readonly Expression[] {
  if (expression.kind === 'Call') {
    return expression.keywords.map((kw) => kw.value);
  }
  if (expression.kind === 'Lambda') {
    return expression.params.flatMap((param): readonly Expression[] =>
      param.default === null ? [] : [param.default]
    );
  }
  if (expression.kind === 'ListComp') {
    return expression.generators.flatMap((clause): readonly Expression[] => [
      clause.target,
      clause.iter,
      ...clause.ifs,
    ]);
  }
  return [];
}

function simpleExpressions(statement: Statement): readonly Expression[] | undefined {
  if (statement.kind === 'Expr') {
    return [statement.value];
  }
  if (statement.kind === 'Return') {
    return statement.value === null ? [] : [statement.value];
  }
  if (statement.kind === 'Assign') {
    return [...statement.targets, statement.value];
  }
  return statement.kind === 'AugAssign' ? [statement.target, statement.value] : undefined;
}

/** The expressions a statement evaluates itself, not those of the statements nested in it. */
export function ownExpressions(statement: Statement): readonly Expression[] {
  const simple = simpleExpressions(statement);
  if (simple !== undefined) {
    return simple;
  }
  if (statement.kind === 'If' || statement.kind === 'While') {
    return [statement.test];
  }
  return statement.kind === 'For' ? [statement.target, statement.iter] : [];
}

export function nestedBodies(statement: Statement): readonly Statement[] {
  const nested = statement.kind === 'If' || statement.kind === 'While' || statement.kind === 'For';
  return nested ? [...statement.body, ...statement.orelse] : [];
}

/** Every statement of a body, nested ones included, each with the for loops it sits in. */
export function placedStatements(
  statements: readonly Statement[],
  loops: readonly ForNode[] = []
): readonly Placed[] {
  return statements.flatMap((statement): readonly Placed[] => [
    { statement, loops },
    ...placedStatements(
      nestedBodies(statement),
      statement.kind === 'For' ? [...loops, statement] : loops
    ),
  ]);
}

export interface Chain {
  readonly root: Expression;
  readonly links: readonly SubscriptNode[];
}

/** `a[i][j]` is the root `a` with two links. Any other expression is its own root. */
export function chainOf(node: Expression): Chain {
  if (node.kind !== 'Subscript') {
    return { root: node, links: [] };
  }
  const inner = chainOf(node.value);
  return { root: inner.root, links: [...inner.links, node] };
}

export function rootName(chain: Chain): string | undefined {
  return chain.root.kind === 'Name' ? chain.root.id : undefined;
}

const TEXT_LIMIT = 40;

function literalText(literal: ConstantNode['literal']): string {
  if (literal.type === 'str') {
    return `'${literal.value}'`;
  }
  if (literal.type === 'bool') {
    return literal.value ? 'True' : 'False';
  }
  return literal.type === 'None' ? 'None' : String(literal.value);
}

function leafText(node: Expression): string | undefined {
  if (node.kind === 'Name') {
    return node.id;
  }
  return node.kind === 'Constant' ? literalText(node.literal) : undefined;
}

function compoundText(node: Expression): string | undefined {
  if (node.kind === 'Attribute') {
    return `${fullText(node.value)}.${node.attr}`;
  }
  if (node.kind === 'Subscript') {
    return `${fullText(node.value)}[${fullText(node.slice)}]`;
  }
  if (node.kind === 'Call') {
    return `${fullText(node.func)}(${node.args.map(fullText).join(', ')})`;
  }
  return node.kind === 'BinOp'
    ? `${fullText(node.left)} ${BINARY_SYMBOLS[node.op]} ${fullText(node.right)}`
    : undefined;
}

function fullText(node: Expression): string {
  return leafText(node) ?? compoundText(node) ?? '...';
}

/** An expression written the way a player would, for a message; cut short when long. */
export function textOf(node: Expression): string {
  const text = fullText(node);
  return text.length > TEXT_LIMIT ? `${text.slice(0, TEXT_LIMIT - 3)}...` : text;
}

/** The constant a literal key writes, so two keys can be told apart; undefined when the key is computed. */
export function literalKey(key: Expression | undefined): string | undefined {
  if (key?.kind !== 'Constant') {
    return undefined;
  }
  const literal = key.literal;
  return literal.type === 'int' || literal.type === 'str'
    ? `${literal.type}:${String(literal.value)}`
    : undefined;
}
