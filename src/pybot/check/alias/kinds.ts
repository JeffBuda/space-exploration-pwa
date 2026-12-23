import { lookup } from '../../../lib/records';
import type { Expression } from '../../ast/nodes';
import { calleeOf, type Callee } from './calls';
import type { DefScope, Kind } from './model';

const IMMUTABLE_KINDS: readonly Kind[] = Object.freeze<readonly Kind[]>([
  'numeric',
  'text',
  'immutable',
]);

/** True for values that can never be changed in place, so two names may share them. */
export function isImmutableKind(kind: Kind): boolean {
  return IMMUTABLE_KINDS.includes(kind);
}

export function joinKinds(first: Kind, second: Kind): Kind {
  if (first === 'bottom') {
    return second;
  }
  if (second === 'bottom' || first === second) {
    return first;
  }
  return isImmutableKind(first) && isImmutableKind(second) ? 'immutable' : 'other';
}

const NUMERIC_BUILTINS: readonly string[] = Object.freeze([
  'len',
  'int',
  'float',
  'bool',
  'round',
  'abs',
  'any',
  'all',
  'isinstance',
]);
const IMMUTABLE_BUILTINS: readonly string[] = Object.freeze(['tuple', 'print', 'range']);
const NUMERIC_METHODS: readonly string[] = Object.freeze([
  'count',
  'index',
  'find',
  'rfind',
  'startswith',
  'endswith',
]);
const TEXT_METHODS: readonly string[] = Object.freeze([
  'upper',
  'lower',
  'strip',
  'lstrip',
  'rstrip',
  'replace',
  'join',
]);
const NUMERIC_RANDOM: readonly string[] = Object.freeze([
  'random',
  'uniform',
  'randint',
  'randrange',
]);

type KindRule = (node: Expression, scope: DefScope) => Kind | undefined;

function constantKind(node: Expression): Kind | undefined {
  if (node.kind !== 'Constant') {
    return undefined;
  }
  if (node.literal.type === 'str') {
    return 'text';
  }
  return node.literal.type === 'None' ? 'immutable' : 'numeric';
}

/** `-x`, `+x` and `not x` give a number, or fault on a list, a dict or text, so they never hold a collection. */
function unaryKind(node: Expression): Kind | undefined {
  return node.kind === 'UnaryOp' ? 'numeric' : undefined;
}

/** `bottom` stands for the other operand, so a loop such as `i = i + 1` can settle on `numeric`. */
function operandPair(left: Kind, right: Kind): readonly [Kind, Kind] {
  if (left === 'bottom') {
    return [right, right];
  }
  return [left, right === 'bottom' ? left : right];
}

function combineImmutable(first: Kind, second: Kind, isAdd: boolean): Kind {
  if (first === 'numeric' && second === 'numeric') {
    return 'numeric';
  }
  return first === 'text' && second === 'text' && isAdd ? 'text' : 'immutable';
}

function arithmeticKind(left: Kind, right: Kind, isAdd: boolean): Kind {
  const [first, second] = operandPair(left, right);
  if (first === 'bottom') {
    return 'bottom';
  }
  if (!isImmutableKind(first) || !isImmutableKind(second)) {
    return 'other';
  }
  return combineImmutable(first, second, isAdd);
}

/** Operators that give a number or fault: no list, dict, tuple or text supports them. */
const NUMBER_ONLY_OPERATORS: readonly string[] = Object.freeze(['Sub', 'Div', 'FloorDiv', 'Pow']);

function binaryKind(node: Expression, scope: DefScope): Kind | undefined {
  if (node.kind !== 'BinOp') {
    return undefined;
  }
  if (NUMBER_ONLY_OPERATORS.includes(node.op)) {
    return 'numeric';
  }
  const kind = arithmeticKind(
    exprKind(node.left, scope),
    exprKind(node.right, scope),
    node.op === 'Add'
  );
  return node.op === 'Mod' && kind === 'other' ? 'immutable' : kind;
}

function logicKind(node: Expression, scope: DefScope): Kind | undefined {
  if (node.kind === 'Compare') {
    return 'numeric';
  }
  if (node.kind !== 'BoolOp') {
    return undefined;
  }
  return node.values.reduce<Kind>(
    (kind, value) => joinKinds(kind, exprKind(value, scope)),
    'bottom'
  );
}

function nameKind(node: Expression, scope: DefScope): Kind | undefined {
  return node.kind === 'Name' ? (lookup(scope.kinds, node.id) ?? 'other') : undefined;
}

function shapeKind(node: Expression): Kind | undefined {
  if (node.kind === 'Tuple' || node.kind === 'Lambda') {
    return 'immutable';
  }
  const isMathConstant =
    node.kind === 'Attribute' && node.value.kind === 'Name' && node.value.id === 'math';
  return isMathConstant ? 'numeric' : undefined;
}

function allOfKind(kinds: readonly Kind[], kind: Kind): boolean {
  return kinds.length > 0 && kinds.every((item) => item === kind);
}

function fixedBuiltinKind(name: string, argumentCount: number): Kind | undefined {
  if (NUMERIC_BUILTINS.includes(name) || (name === 'sum' && argumentCount === 1)) {
    return 'numeric';
  }
  if (name === 'str') {
    return 'text';
  }
  return IMMUTABLE_BUILTINS.includes(name) ? 'immutable' : undefined;
}

function pickedKind(name: string, args: readonly Expression[], scope: DefScope): Kind {
  const kinds = args.map((arg) => exprKind(arg, scope));
  const pair = (name === 'min' || name === 'max') && args.length >= 2;
  if (pair && allOfKind(kinds, 'numeric')) {
    return 'numeric';
  }
  return pair && allOfKind(kinds, 'text') ? 'text' : 'other';
}

function builtinKind(name: string, args: readonly Expression[], scope: DefScope): Kind {
  return fixedBuiltinKind(name, args.length) ?? pickedKind(name, args, scope);
}

function calleeKind(callee: Callee, args: readonly Expression[], scope: DefScope): Kind {
  if (callee.tag === 'builtin') {
    return builtinKind(callee.name, args, scope);
  }
  if (callee.tag === 'module') {
    const numeric = callee.module === 'math' || NUMERIC_RANDOM.includes(callee.member);
    return numeric ? 'numeric' : 'other';
  }
  if (callee.tag !== 'method') {
    return 'other';
  }
  if (NUMERIC_METHODS.includes(callee.attr)) {
    return 'numeric';
  }
  return TEXT_METHODS.includes(callee.attr) ? 'text' : 'other';
}

function callKind(node: Expression, scope: DefScope): Kind | undefined {
  return node.kind === 'Call' ? calleeKind(calleeOf(node, scope), node.args, scope) : undefined;
}

const KIND_RULES: readonly KindRule[] = Object.freeze<readonly KindRule[]>([
  constantKind,
  unaryKind,
  binaryKind,
  logicKind,
  nameKind,
  shapeKind,
  callKind,
]);

export function exprKind(node: Expression, scope: DefScope): Kind {
  const found = KIND_RULES.reduce<Kind | undefined>(
    (kind, rule) => kind ?? rule(node, scope),
    undefined
  );
  return found ?? 'other';
}
