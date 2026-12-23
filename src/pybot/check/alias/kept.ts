import type { CallNode, Expression, Statement } from '../../ast/nodes';
import { targetNames } from '../scope';
import { calleeOf, type Callee } from './calls';
import { chainOf } from './exprs';
import type { DefScope, Kept } from './model';
import { callSitesOf } from './sites';

/** `read` uses a value at once; `keep` may store it, so a second reference to it could outlive the use. */
export type Position = 'read' | 'keep';

/** Methods that only look at their arguments, so a name passed to them is not kept. */
const READING_METHODS: readonly string[] = Object.freeze([
  'extend',
  'update',
  'count',
  'index',
  'remove',
  'join',
  'startswith',
  'endswith',
  'find',
  'rfind',
  'replace',
  'split',
  'rsplit',
  'strip',
  'lstrip',
  'rstrip',
]);

/** Methods whose result is a live view of the receiver, so keeping the result keeps the receiver. */
export const VIEW_METHODS: readonly string[] = Object.freeze(['keys', 'values', 'items']);

/** `memory` methods that hand back an item stored in it. */
const MEMORY_GETTERS: readonly string[] = Object.freeze(['get', 'pop', 'setdefault']);

const MEMORY = 'memory';

type MethodCallee = Extract<Callee, { readonly tag: 'method' }>;

type KeptRule = (
  node: Expression,
  position: Position,
  scope: DefScope
) => readonly Kept[] | undefined;

function reads(nodes: readonly Expression[], scope: DefScope): readonly Kept[] {
  return nodes.flatMap((node) => keptUses(node, 'read', scope));
}

function keeps(nodes: readonly Expression[], scope: DefScope): readonly Kept[] {
  return nodes.flatMap((node) => keptUses(node, 'keep', scope));
}

function nameRule(node: Expression, position: Position): readonly Kept[] | undefined {
  if (node.kind !== 'Name') {
    return undefined;
  }
  return position === 'keep'
    ? [{ root: node.id, key: undefined, span: node.span, bare: true }]
    : [];
}

function subscriptRule(
  node: Expression,
  position: Position,
  scope: DefScope
): readonly Kept[] | undefined {
  if (node.kind !== 'Subscript') {
    return undefined;
  }
  const chain = chainOf(node);
  const isMemory = chain.root.kind === 'Name' && chain.root.id === MEMORY;
  const own: readonly Kept[] =
    isMemory && position === 'keep' && chain.links.length === 1
      ? [{ root: MEMORY, key: chain.links[0]?.slice, span: node.span, bare: false }]
      : [];
  const rest = chain.root.kind === 'Name' ? [] : reads([chain.root], scope);
  return [
    ...own,
    ...rest,
    ...reads(
      chain.links.map((link) => link.slice),
      scope
    ),
  ];
}

function operatorRule(
  node: Expression,
  _position: Position,
  scope: DefScope
): readonly Kept[] | undefined {
  if (node.kind === 'BinOp') {
    return reads([node.left, node.right], scope);
  }
  if (node.kind === 'UnaryOp') {
    return reads([node.operand], scope);
  }
  return node.kind === 'Compare' ? reads([node.left, ...node.comparators], scope) : undefined;
}

function boolRule(
  node: Expression,
  position: Position,
  scope: DefScope
): readonly Kept[] | undefined {
  return node.kind === 'BoolOp'
    ? node.values.flatMap((value) => keptUses(value, position, scope))
    : undefined;
}

function containerRule(
  node: Expression,
  _position: Position,
  scope: DefScope
): readonly Kept[] | undefined {
  if (node.kind === 'Tuple' || node.kind === 'List') {
    return keeps(node.elts, scope);
  }
  return node.kind === 'Dict' ? keeps([...node.keys, ...node.values], scope) : undefined;
}

function attributeRule(
  node: Expression,
  _position: Position,
  scope: DefScope
): readonly Kept[] | undefined {
  return node.kind === 'Attribute' ? reads([node.value], scope) : undefined;
}

function isBareMemory(node: Expression): boolean {
  return node.kind === 'Name' && node.id === MEMORY;
}

function getterUse(receiver: Expression, call: CallNode, attr: string): readonly Kept[] {
  return isBareMemory(receiver) && MEMORY_GETTERS.includes(attr)
    ? [{ root: MEMORY, key: call.args[0], span: call.span, bare: false }]
    : [];
}

function callAllArgs(node: CallNode): readonly Expression[] {
  return [...node.args, ...node.keywords.map((kw) => kw.value)];
}

function methodUses(
  node: CallNode,
  callee: MethodCallee,
  position: Position,
  scope: DefScope
): readonly Kept[] {
  const { receiver, attr } = callee;
  const receiverPosition = VIEW_METHODS.includes(attr) ? position : 'read';
  const getter = position === 'keep' ? getterUse(receiver, node, attr) : [];
  const allArgs = callAllArgs(node);
  const argumentsPosition = READING_METHODS.includes(attr)
    ? reads(allArgs, scope)
    : keeps(allArgs, scope);
  return [...keptUses(receiver, receiverPosition, scope), ...getter, ...argumentsPosition];
}

function builtinUses(name: string, node: CallNode, scope: DefScope): readonly Kept[] {
  const allArgs = callAllArgs(node);
  const returnsArgument =
    ((name === 'min' || name === 'max' || name === 'sum') && node.args.length >= 2) ||
    ((name === 'min' || name === 'max') && node.keywords.some((kw) => kw.arg === 'default'));
  return returnsArgument ? keeps(allArgs, scope) : reads(allArgs, scope);
}

function callRule(
  node: Expression,
  position: Position,
  scope: DefScope
): readonly Kept[] | undefined {
  if (node.kind !== 'Call') {
    return undefined;
  }
  const callee = calleeOf(node, scope);
  if (callee.tag === 'builtin') {
    return builtinUses(callee.name, node, scope);
  }
  if (callee.tag === 'module') {
    return reads(callAllArgs(node), scope);
  }
  if (callee.tag === 'method') {
    return methodUses(node, callee, position, scope);
  }
  return [...reads([node.func], scope), ...keeps(callAllArgs(node), scope)];
}

function lambdaRule(
  node: Expression,
  _position: Position,
  scope: DefScope
): readonly Kept[] | undefined {
  if (node.kind !== 'Lambda') return undefined;
  const params = new Set(node.params.map((param) => param.name));
  const defaults = node.params.flatMap((p): readonly Expression[] =>
    p.default ? [p.default] : []
  );
  return [
    ...keeps(defaults, scope),
    ...keeps([node.body], scope).filter((use) => !params.has(use.root)),
  ];
}

function listCompRule(
  node: Expression,
  _position: Position,
  scope: DefScope
): readonly Kept[] | undefined {
  if (node.kind !== 'ListComp') return undefined;
  const bound = new Set(node.generators.flatMap((clause) => targetNames(clause.target)));
  const clauseUses = node.generators.flatMap((clause): readonly Kept[] => [
    ...reads([clause.iter], scope),
    ...reads(clause.ifs, scope).filter((use) => !bound.has(use.root)),
  ]);
  return [...clauseUses, ...keeps([node.elt], scope).filter((use) => !bound.has(use.root))];
}

const KEPT_RULES: readonly KeptRule[] = Object.freeze<readonly KeptRule[]>([
  nameRule,
  subscriptRule,
  operatorRule,
  boolRule,
  containerRule,
  attributeRule,
  callRule,
  lambdaRule,
  listCompRule,
]);

/**
 * The names, and the `memory` items, an expression uses where a second reference to them could be kept. Plain
 * operands, indexes, tests and the arguments of builtins that only read are not kept; a name that lands in a display,
 * is passed to the script's own function or to a method that stores it, or is the value of an assignment, is.
 */
export function keptUses(node: Expression, position: Position, scope: DefScope): readonly Kept[] {
  return (
    KEPT_RULES.reduce<readonly Kept[] | undefined>(
      (found, rule) => found ?? rule(node, position, scope),
      undefined
    ) ?? []
  );
}

function targetUses(target: Expression, scope: DefScope): readonly Kept[] {
  if (target.kind === 'Tuple' || target.kind === 'List') {
    return target.elts.flatMap((element) => targetUses(element, scope));
  }
  return target.kind === 'Subscript' || target.kind === 'Attribute' ? reads([target], scope) : [];
}

function returnUses(value: Expression, scope: DefScope): readonly Kept[] {
  const stored = keeps([value], scope);
  return callSitesOf([value], scope).length > 0
    ? stored
    : stored.filter((use) => use.root === MEMORY);
}

function controlKept(statement: Statement, scope: DefScope): readonly Kept[] {
  if (statement.kind === 'If' || statement.kind === 'While') {
    return reads([statement.test], scope);
  }
  return statement.kind === 'For'
    ? [...reads([statement.iter], scope), ...targetUses(statement.target, scope)]
    : [];
}

/** What one statement keeps. A returned value ends the def, so only `memory` still counts there, unless it also changes something. */
export function statementKept(statement: Statement, scope: DefScope): readonly Kept[] {
  if (statement.kind === 'Expr') {
    return reads([statement.value], scope);
  }
  if (statement.kind === 'Return') {
    return statement.value === null ? [] : returnUses(statement.value, scope);
  }
  if (statement.kind === 'Assign') {
    return [
      ...keeps([statement.value], scope),
      ...statement.targets.flatMap((target) => targetUses(target, scope)),
    ];
  }
  if (statement.kind === 'AugAssign') {
    return [...reads([statement.value], scope), ...targetUses(statement.target, scope)];
  }
  return controlKept(statement, scope);
}
