import type {
  BoolOpNode,
  CompareNode,
  ConstantNode,
  Expression,
  BinOpNode,
  Literal,
  Span,
  UnaryOpNode,
} from '../ast/nodes';
import { errorAt, type PyError } from './errors';
import { evalCall } from './callSites';
import { evalLambda, evalListComp } from './comprehensions';
import { evalAttribute, evalDict, evalSequence, evalSubscript } from './displays';
import { settleSequence } from './natives';
import { spend } from './meter';
import { lookupName } from './scope';
import { done, failure, type Step, type VmState } from './state';
import { traceResult, traceSeq } from './tracing';
import { binaryOperation, compareOperation, unaryOperation } from './operators';
import type { Outcome } from './outcome';
import {
  boolValue,
  floatValue,
  intValue,
  isIntInRange,
  strValue,
  truthy,
  NONE,
  type Value,
} from './values';

/** Expressions that need no operator: literals, names, calls and the list and tuple displays. */
type PrimaryNode = Extract<Expression, { readonly kind: 'Constant' | 'Name' | 'Call' }>;
/** Expressions that build or read collections, lambdas, or comprehensions. */
type DisplayNode = Extract<
  Expression,
  { readonly kind: 'Tuple' | 'List' | 'Dict' | 'Subscript' | 'Attribute' | 'Lambda' | 'ListComp' }
>;
/** Expressions that combine operands. */
type OperatorNode = Extract<
  Expression,
  { readonly kind: 'BinOp' | 'UnaryOp' | 'BoolOp' | 'Compare' }
>;

const PRIMARY_KINDS: readonly Expression['kind'][] = Object.freeze(['Constant', 'Name', 'Call']);
const DISPLAY_KINDS: readonly Expression['kind'][] = Object.freeze([
  'Tuple',
  'List',
  'Dict',
  'Subscript',
  'Attribute',
  'Lambda',
  'ListComp',
]);
const OPERATOR_KINDS: readonly Expression['kind'][] = Object.freeze([
  'BinOp',
  'UnaryOp',
  'BoolOp',
  'Compare',
]);

function isPrimary(node: Expression): node is PrimaryNode {
  return PRIMARY_KINDS.includes(node.kind);
}

function isDisplay(node: Expression): node is DisplayNode {
  return DISPLAY_KINDS.includes(node.kind);
}

function isOperator(node: Expression): node is OperatorNode {
  return OPERATOR_KINDS.includes(node.kind);
}

/** Evaluates one expression. Every node costs one instruction before it runs (LANGUAGE.md section 8). */
export function evalExpr(state: VmState, node: Expression): Step<Value> {
  const charged = spend(state, node.span, 1, node.kind);
  return charged.ok
    ? traceResult(evalCharged(charged.state, node), traceSeq(charged.state))
    : charged;
}

function evalCharged(state: VmState, node: Expression): Step<Value> {
  if (isPrimary(node)) {
    return evalPrimary(state, node);
  }
  if (isDisplay(node)) {
    return evalDisplay(state, node);
  }
  if (isOperator(node)) {
    return evalOperator(state, node);
  }
  return failure(state, notYet(node.span));
}

function evalPrimary(state: VmState, node: PrimaryNode): Step<Value> {
  switch (node.kind) {
    case 'Constant':
      return fromOutcome(state, constantValue(node));
    case 'Name':
      return lookupName(state, node.id, node.span);
    case 'Call':
      return evalCall(state, node);
  }
}

function evalDisplay(state: VmState, node: DisplayNode): Step<Value> {
  switch (node.kind) {
    case 'Tuple':
    case 'List':
      return evalSequence(state, node);
    case 'Dict':
      return evalDict(state, node);
    case 'Subscript':
      return evalSubscript(state, node);
    case 'Attribute':
      return evalAttribute(state, node);
    case 'Lambda':
      return evalLambda(state, node);
    case 'ListComp':
      return evalListComp(state, node);
  }
}

function evalOperator(state: VmState, node: OperatorNode): Step<Value> {
  switch (node.kind) {
    case 'BinOp':
      return evalBinary(state, node);
    case 'UnaryOp':
      return evalUnary(state, node);
    case 'BoolOp':
      return evalBoolChain(state, node, 0);
    case 'Compare':
      return evalCompare(state, node);
  }
}

function fromOutcome<T>(state: VmState, outcome: Outcome<T>): Step<T> {
  return outcome.ok ? done(state, outcome.value) : failure(state, outcome.error);
}

function notYet(span: Span): PyError {
  return errorAt('NotYetSupported', 'PyBot does not run this kind of expression yet', span);
}

function constantValue(node: ConstantNode): Outcome<Value> {
  return literalValue(node.literal, node.span);
}

function literalValue(literal: Literal, span: Span): Outcome<Value> {
  switch (literal.type) {
    case 'None':
      return { ok: true, value: NONE };
    case 'bool':
      return { ok: true, value: { type: 'bool', value: literal.value } };
    case 'float':
      return { ok: true, value: floatValue(literal.value) };
    case 'str':
      return { ok: true, value: strValue(literal.value) };
    case 'int': {
      const value = Number(literal.value);
      return isIntInRange(value)
        ? { ok: true, value: intValue(value) }
        : {
            ok: false,
            error: errorAt(
              'OverflowError',
              'integer literal is outside the PyBot range of +/-(2^53 - 1)',
              span
            ),
          };
    }
  }
}

function evalBinary(state: VmState, node: BinOpNode): Step<Value> {
  const left = evalExpr(state, node.left);
  if (!left.ok) {
    return left;
  }
  const right = evalExpr(left.state, node.right);
  if (!right.ok) {
    return right;
  }
  const result = binaryOperation(node.op, left.value, right.value, node.span);
  if (!result.ok) {
    return failure(right.state, result.error);
  }
  const settled = settleSequence(right.state, result.value, node.span);
  return settled.ok ? done(settled.state, result.value) : settled;
}

function evalUnary(state: VmState, node: UnaryOpNode): Step<Value> {
  const operand = evalExpr(state, node.operand);
  if (!operand.ok) {
    return operand;
  }
  return fromOutcome(operand.state, unaryOperation(node.op, operand.value, node.span));
}

/**
 * `and` and `or` return the operand that decided them, not a bool, and stop evaluating at that operand (LANGUAGE.md
 * section 3). The chain has at least two operands, so index 0 always exists.
 */
function evalBoolChain(state: VmState, node: BoolOpNode, index: number): Step<Value> {
  const part = evalExpr(state, node.values[index]);
  if (!part.ok) {
    return part;
  }
  const decides = node.op === 'And' ? !truthy(part.value) : truthy(part.value);
  const isLast = index === node.values.length - 1;
  return decides || isLast ? part : evalBoolChain(part.state, node, index + 1);
}

function evalCompare(state: VmState, node: CompareNode): Step<Value> {
  const first = evalExpr(state, node.left);
  if (!first.ok) {
    return first;
  }
  return evalCompareLink(first.state, node, 0, first.value);
}

/** `a < b < c` evaluates each middle operand once and stops at the first false link (LANGUAGE.md section 3). */
function evalCompareLink(
  state: VmState,
  node: CompareNode,
  index: number,
  left: Value
): Step<Value> {
  const right = evalExpr(state, node.comparators[index]);
  if (!right.ok) {
    return right;
  }
  const link = compareOperation(node.ops[index], left, right.value, node.span);
  if (!link.ok) {
    return failure(right.state, link.error);
  }
  const isLast = index === node.ops.length - 1;
  if (!link.value || isLast) {
    return done(right.state, boolValue(link.value));
  }
  return evalCompareLink(right.state, node, index + 1, right.value);
}
