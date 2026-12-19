import type {
  BoolOpNode,
  CallNode,
  CompareNode,
  ConstantNode,
  Expression,
  BinOpNode,
  Literal,
  SequenceNode,
  Span,
  UnaryOpNode,
} from '../ast/nodes';
import { errorAt, type PyError } from './errors';
import { callFunction } from './calls';
import { allocate, spend } from './meter';
import { lookupName } from './scope';
import { done, failure, type Step, type VmState } from './state';
import { binaryOperation, compareOperation, unaryOperation, type Outcome } from './operators';
import {
  boolValue,
  floatValue,
  intValue,
  isIntInRange,
  strValue,
  truthy,
  typeName,
  NONE,
  listValue,
  tupleValue,
  type Value,
} from './values';

/** Expressions that need no operator: literals, names, calls and the list and tuple displays. */
type PrimaryNode = Extract<
  Expression,
  { readonly kind: 'Constant' | 'Name' | 'Call' | 'Tuple' | 'List' }
>;
/** Expressions that combine operands. */
type OperatorNode = Extract<
  Expression,
  { readonly kind: 'BinOp' | 'UnaryOp' | 'BoolOp' | 'Compare' }
>;

const PRIMARY_KINDS: readonly Expression['kind'][] = Object.freeze([
  'Constant',
  'Name',
  'Call',
  'Tuple',
  'List',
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

function isOperator(node: Expression): node is OperatorNode {
  return OPERATOR_KINDS.includes(node.kind);
}

/** Evaluates one expression. Every node costs one instruction before it runs (LANGUAGE.md section 8). */
export function evalExpr(state: VmState, node: Expression): Step<Value> {
  const charged = spend(state, node.span);
  return charged.ok ? evalCharged(charged.state, node) : charged;
}

function evalCharged(state: VmState, node: Expression): Step<Value> {
  if (isPrimary(node)) {
    return evalPrimary(state, node);
  }
  if (isOperator(node)) {
    return evalOperator(state, node);
  }
  return failure(notYet(node.span));
}

function evalPrimary(state: VmState, node: PrimaryNode): Step<Value> {
  switch (node.kind) {
    case 'Constant':
      return fromOutcome(state, constantValue(node));
    case 'Name':
      return lookupName(state, node.id, node.span);
    case 'Call':
      return evalCall(state, node);
    case 'Tuple':
    case 'List':
      return evalSequence(state, node);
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
  return outcome.ok ? done(state, outcome.value) : failure(outcome.error);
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
  return fromOutcome(right.state, binaryOperation(node.op, left.value, right.value, node.span));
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
    return failure(link.error);
  }
  const isLast = index === node.ops.length - 1;
  if (!link.value || isLast) {
    return done(right.state, boolValue(link.value));
  }
  return evalCompareLink(right.state, node, index + 1, right.value);
}

/** Evaluates expressions left to right, threading the state through. */
function evalAll(state: VmState, nodes: readonly Expression[]): Step<readonly Value[]> {
  return nodes.reduce<Step<readonly Value[]>>(
    (acc, node) => {
      if (!acc.ok) {
        return acc;
      }
      const item = evalExpr(acc.state, node);
      return item.ok ? done(item.state, [...acc.value, item.value]) : item;
    },
    done(state, [])
  );
}

function evalSequence(state: VmState, node: SequenceNode): Step<Value> {
  const allocated = allocate(state, node.span);
  if (!allocated.ok) {
    return allocated;
  }
  const items = evalAll(allocated.state, node.elts);
  if (!items.ok) {
    return items;
  }
  const build = node.kind === 'List' ? listValue : tupleValue;
  return done(items.state, build(items.value));
}

function evalCall(state: VmState, node: CallNode): Step<Value> {
  const callee = evalExpr(state, node.func);
  if (!callee.ok) {
    return callee;
  }
  const args = evalAll(callee.state, node.args);
  if (!args.ok) {
    return args;
  }
  if (callee.value.type !== 'function') {
    return failure(
      errorAt('TypeError', `'${typeName(callee.value)}' object is not callable`, node.span)
    );
  }
  return callFunction(args.state, callee.value.definition, args.value, node.span);
}
