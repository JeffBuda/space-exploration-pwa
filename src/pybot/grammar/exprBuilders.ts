import { PYBOT_LIMITS } from '../limits';
import type {
  BinaryOperator,
  BoolOperator,
  CompareOperator,
  ComprehensionNode,
  ConstantNode,
  Expression,
  InvalidNode,
  KeywordNode,
  LambdaNode,
  NameNode,
  ParamNode,
  PyNode,
  Span,
  SequenceNode,
  UnaryOperator,
  UnsupportedConstruct,
  UnsupportedNode,
} from '../ast/nodes';
import { decodeStrict } from './strings';

interface Step {
  readonly op: BinaryOperator;
  readonly operand: Expression;
}

interface CompareStep {
  readonly op: CompareOperator;
  readonly operand: Expression;
}

type CallArg = Expression | KeywordNode;

interface RawCompClause {
  readonly target: Expression;
  readonly iter: Expression;
  readonly ifs: readonly Expression[];
  readonly span: Span;
}

type Trailer =
  | { readonly kind: 'attr'; readonly name: string }
  | { readonly kind: 'call'; readonly args: readonly CallArg[] }
  | { readonly kind: 'sub'; readonly slice: Expression };

export function invalid(code: InvalidNode['code'], span: Span): InvalidNode {
  return { kind: 'Invalid', code, span };
}

export function unsupported(
  construct: UnsupportedConstruct,
  children: readonly PyNode[],
  span: Span
): UnsupportedNode {
  return { kind: 'Unsupported', construct, children, span };
}

export function name(id: string, span: Span): NameNode {
  return { kind: 'Name', id, ctx: 'Load', span };
}

export function constant(literal: ConstantNode['literal'], span: Span): ConstantNode {
  return { kind: 'Constant', literal, span };
}

const withoutUnderscores = (text: string) => text.replace(/_/g, '');

export function intLiteral(text: string, span: Span): ConstantNode {
  return constant({ type: 'int', value: BigInt(withoutUnderscores(text)) }, span);
}

export function floatLiteral(text: string, span: Span): ConstantNode {
  return constant({ type: 'float', value: Number(withoutUnderscores(text)) }, span);
}

/** A string literal: f, b and r prefixes and triple quotes are named (PB-137); a plain one decodes (PB-040). */
export function stringLiteral(
  prefix: string,
  body: string,
  triple: boolean,
  span: Span
): Expression {
  const lower = prefix.toLowerCase();
  if (lower.includes('f')) {
    return unsupported('f_string', [], span);
  }
  if (lower.includes('b')) {
    return unsupported('bytes', [], span);
  }
  if (lower.includes('r')) {
    return unsupported('raw_string', [], span);
  }
  if (triple) {
    return unsupported('triple_quoted_string', [], span);
  }
  const decoded = decodeStrict(body);
  if (decoded.kind === 'ok') {
    return constant({ type: 'str', value: decoded.value }, span);
  }
  return decoded.kind === 'unicode_name'
    ? unsupported('unicode_name_escape', [], span)
    : invalid('syntax', span);
}

/** Left-nested binary operators; a run of more than maxChain operands is refused (PB-053). */
export function binaryChain(first: Expression, steps: readonly Step[], span: Span): Expression {
  if (steps.length + 1 > PYBOT_LIMITS.maxChain) {
    return invalid('too_deep', span);
  }
  return steps.reduce<Expression>(
    (left, step): Expression => ({ kind: 'BinOp', left, op: step.op, right: step.operand, span }),
    first
  );
}

export function compareChain(
  left: Expression,
  steps: readonly CompareStep[],
  span: Span
): Expression {
  if (steps.length + 1 > PYBOT_LIMITS.maxChain) {
    return invalid('too_deep', span);
  }
  if (steps.length === 0) {
    return left;
  }
  return {
    kind: 'Compare',
    left,
    ops: steps.map((step) => step.op),
    comparators: steps.map((step) => step.operand),
    span,
  };
}

export function boolChain(op: BoolOperator, values: readonly Expression[], span: Span): Expression {
  return values.length === 1 ? values[0] : { kind: 'BoolOp', op, values, span };
}

export function unaryOp(op: UnaryOperator, operand: Expression, span: Span): Expression {
  return { kind: 'UnaryOp', op, operand, span };
}

export function binary(
  left: Expression,
  op: BinaryOperator,
  right: Expression,
  span: Span
): Expression {
  return { kind: 'BinOp', left, op, right, span };
}

export function keywordArg(arg: string, value: Expression, span: Span): KeywordNode {
  return { kind: 'keyword', arg, value, span };
}

export function lambda(params: readonly ParamNode[], body: Expression, span: Span): LambdaNode {
  return { kind: 'Lambda', params, body, span };
}

function buildClause(clause: RawCompClause): ComprehensionNode | undefined {
  const target = asStore(clause.target);
  return target === undefined
    ? undefined
    : { kind: 'comprehension', target, iter: clause.iter, ifs: clause.ifs, span: clause.span };
}

export function listComp(
  elt: Expression,
  clauses: readonly RawCompClause[],
  span: Span
): Expression {
  const built = clauses.map(buildClause);
  if (built.some((clause) => clause === undefined)) {
    return invalid('syntax', span);
  }
  const generators = built.filter((clause): clause is ComprehensionNode => clause !== undefined);
  return { kind: 'ListComp', elt, generators, span };
}

function buildCall(func: Expression, items: readonly CallArg[], span: Span): Expression {
  const firstKeyword = items.findIndex((item) => item.kind === 'keyword');
  const positionalAfterKeyword =
    firstKeyword !== -1 && items.slice(firstKeyword).some((item) => item.kind !== 'keyword');
  if (positionalAfterKeyword) {
    return invalid('syntax', span);
  }
  const args = items.filter((item): item is Expression => item.kind !== 'keyword');
  const keywords = items.filter((item): item is KeywordNode => item.kind === 'keyword');
  return { kind: 'Call', func, args, keywords, span };
}

function applyTrailer(value: Expression, trailer: Trailer, span: Span): Expression {
  switch (trailer.kind) {
    case 'attr':
      return { kind: 'Attribute', value, attr: trailer.name, ctx: 'Load', span };
    case 'call':
      return buildCall(value, trailer.args, span);
    case 'sub':
      return { kind: 'Subscript', value, slice: trailer.slice, ctx: 'Load', span };
  }
}

/** Attribute, call and subscript chains, left-nested; the same chain limit applies. */
export function postfix(head: Expression, trailers: readonly Trailer[], span: Span): Expression {
  if (trailers.length + 1 > PYBOT_LIMITS.maxChain) {
    return invalid('too_deep', span);
  }
  return trailers.reduce<Expression>((value, trailer) => applyTrailer(value, trailer, span), head);
}

export function sequence(
  kind: SequenceNode['kind'],
  elts: readonly Expression[],
  span: Span
): SequenceNode {
  return { kind, elts, ctx: 'Load', span };
}

/** A parenthesised or bracketed item list is a tuple when it has a comma, and the item itself otherwise. */
export function tupleOrSingle(
  items: readonly Expression[],
  comma: boolean,
  span: Span
): Expression {
  return comma || items.length !== 1 ? sequence('Tuple', items, span) : items[0];
}

export function dictFrom(
  pairs: readonly (readonly [Expression, Expression])[],
  span: Span
): Expression {
  return {
    kind: 'Dict',
    keys: pairs.map(([key]) => key),
    values: pairs.map(([, value]) => value),
    span,
  };
}

export function ifExp(
  test: Expression,
  body: Expression,
  orelse: Expression,
  span: Span
): Expression {
  return { kind: 'IfExp', test, body, orelse, span };
}

export function slice(parts: readonly (Expression | null)[], span: Span): UnsupportedNode {
  return unsupported(
    'slice',
    parts.filter((part): part is Expression => part !== null),
    span
  );
}

/** The Store form of an assignable target, or undefined when the expression cannot be assigned to. */
export function asStore(target: Expression): Expression | undefined {
  if (target.kind === 'Tuple' || target.kind === 'List') {
    return storeSequence(target);
  }
  if (target.kind === 'Name' || target.kind === 'Attribute' || target.kind === 'Subscript') {
    return { ...target, ctx: 'Store' };
  }
  return undefined;
}

function storeSequence(target: SequenceNode): SequenceNode | undefined {
  const elts = storeAll(target.elts);
  return elts === undefined ? undefined : { ...target, elts, ctx: 'Store' };
}

export function storeAll(targets: readonly Expression[]): readonly Expression[] | undefined {
  const stored = targets.map(asStore);
  return stored.every((item): item is Expression => item !== undefined) ? stored : undefined;
}
