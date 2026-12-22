import type { Expression } from '../../ast/nodes';
import { calleeOf, type Callee } from './calls';
import { exprKind, isImmutableKind } from './kinds';
import type { DefScope } from './model';

/** Builtins whose result is a new object or an immutable value, never one that already exists. */
const NEW_BUILTINS: readonly string[] = Object.freeze([
  'list',
  'dict',
  'tuple',
  'sorted',
  'str',
  'int',
  'float',
  'bool',
  'len',
  'abs',
  'round',
  'range',
  'any',
  'all',
  'isinstance',
  'print',
]);

/** Methods that build a new list, dict, tuple or str from their receiver. */
const NEW_METHODS: readonly string[] = Object.freeze([
  'copy',
  'split',
  'rsplit',
  'splitlines',
  'partition',
  'rpartition',
]);

type OwnedRule = (node: Expression, scope: DefScope) => boolean | undefined;

const OWNED_DISPLAY_KINDS: readonly Expression['kind'][] = Object.freeze([
  'List',
  'Dict',
  'Tuple',
  'ListComp',
  'Lambda',
  'BinOp',
  'UnaryOp',
  'Compare',
]);

function displayOwned(node: Expression): boolean | undefined {
  return OWNED_DISPLAY_KINDS.includes(node.kind) ? true : undefined;
}

function boolOwned(node: Expression, scope: DefScope): boolean | undefined {
  return node.kind === 'BoolOp' ? node.values.every((value) => isOwned(value, scope)) : undefined;
}

function calleeOwned(callee: Callee): boolean {
  if (callee.tag === 'builtin') {
    return NEW_BUILTINS.includes(callee.name);
  }
  if (callee.tag === 'module') {
    return callee.member !== 'choice';
  }
  return callee.tag === 'method' && NEW_METHODS.includes(callee.attr);
}

function callOwned(node: Expression, scope: DefScope): boolean | undefined {
  return node.kind === 'Call' ? calleeOwned(calleeOf(node, scope)) : undefined;
}

const OWNED_RULES: readonly OwnedRule[] = Object.freeze<readonly OwnedRule[]>([
  displayOwned,
  boolOwned,
  callOwned,
]);

/**
 * True when the value is new or immutable, so no other name or container can already hold it: a literal, a display,
 * an operator's result, a copy, or an immutable value. A name, an item, an attribute or a call of the script's own
 * code could be the very list or dict something else holds, so they are not owned.
 */
export function isOwned(node: Expression, scope: DefScope): boolean {
  if (isImmutableKind(exprKind(node, scope))) {
    return true;
  }
  return (
    OWNED_RULES.reduce<boolean | undefined>(
      (found, rule) => found ?? rule(node, scope),
      undefined
    ) ?? false
  );
}
