import type { CallNode, Expression } from '../../ast/nodes';
import { calleeOf } from './calls';
import { chainOf, literalKey } from './exprs';
import { VIEW_METHODS } from './kept';
import type { DefScope, Ref, Site } from './model';

/** Builtins that return an iterator reading its arguments as the loop goes. Copying builtins such as list() are not here. */
const LAZY_BUILTINS: readonly string[] = Object.freeze(['zip', 'enumerate', 'reversed']);

/** `memory` methods that return an item stored in it, which a loop would then read item by item. */
const MEMORY_ITEM_METHODS: readonly string[] = Object.freeze(['get', 'pop', 'setdefault']);

const MEMORY = 'memory';

type LiveRule = (node: Expression, scope: DefScope) => readonly Ref[] | undefined;

function nameLive(node: Expression): readonly Ref[] | undefined {
  return node.kind === 'Name' ? [{ root: node.id, key: undefined, span: node.span }] : undefined;
}

function boolLive(node: Expression, scope: DefScope): readonly Ref[] | undefined {
  return node.kind === 'BoolOp'
    ? node.values.flatMap((value) => liveRefs(value, scope))
    : undefined;
}

function subscriptLive(node: Expression): readonly Ref[] | undefined {
  if (node.kind !== 'Subscript') {
    return undefined;
  }
  const chain = chainOf(node);
  const isMemory = chain.root.kind === 'Name' && chain.root.id === MEMORY;
  return isMemory ? [{ root: MEMORY, key: chain.links[0]?.slice, span: node.span }] : [];
}

function lazyLive(name: string, args: readonly Expression[], scope: DefScope): readonly Ref[] {
  return LAZY_BUILTINS.includes(name) ? args.flatMap((arg) => liveRefs(arg, scope)) : [];
}

function methodLive(
  node: CallNode,
  receiver: Expression,
  attr: string,
  scope: DefScope
): readonly Ref[] {
  if (VIEW_METHODS.includes(attr)) {
    return liveRefs(receiver, scope);
  }
  const isItem =
    receiver.kind === 'Name' && receiver.id === MEMORY && MEMORY_ITEM_METHODS.includes(attr);
  return isItem ? [{ root: MEMORY, key: node.args[0], span: node.span }] : [];
}

function callLive(node: Expression, scope: DefScope): readonly Ref[] | undefined {
  if (node.kind !== 'Call') {
    return undefined;
  }
  const callee = calleeOf(node, scope);
  if (callee.tag === 'builtin') {
    return lazyLive(callee.name, node.args, scope);
  }
  return callee.tag === 'method' ? methodLive(node, callee.receiver, callee.attr, scope) : [];
}

const LIVE_RULES: readonly LiveRule[] = Object.freeze<readonly LiveRule[]>([
  nameLive,
  boolLive,
  subscriptLive,
  callLive,
]);

/** The names, and `memory` items, that a for loop over this expression keeps reading while it runs. */
export function liveRefs(node: Expression, scope: DefScope): readonly Ref[] {
  return (
    LIVE_RULES.reduce<readonly Ref[] | undefined>(
      (found, rule) => found ?? rule(node, scope),
      undefined
    ) ?? []
  );
}

/** Two `memory` keys may be the same item unless both are different constants. */
export function keysMayMatch(
  first: Expression | undefined,
  second: Expression | undefined
): boolean {
  const left = literalKey(first);
  const right = literalKey(second);
  return left === undefined || right === undefined || left === right;
}

/** True when changing at `site` changes something a loop over `ref` is still reading. */
export function conflicts(site: Site, ref: Ref): boolean {
  return site.root === ref.root && (ref.root !== MEMORY || keysMayMatch(site.key, ref.key));
}
