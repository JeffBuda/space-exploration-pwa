import type { CallNode, Expression, Statement } from '../../ast/nodes';
import { calleeOf } from './calls';
import { chainOf, ownExpressions, rootName, subexpressions } from './exprs';
import { exprKind, isImmutableKind } from './kinds';
import type { DefScope, Site } from './model';

/** Methods that change a list or dict in place in Python. */
const MUTATING_METHODS: readonly string[] = Object.freeze([
  'append',
  'clear',
  'extend',
  'insert',
  'pop',
  'popitem',
  'remove',
  'reverse',
  'setdefault',
  'sort',
  'update',
]);

/** Operators whose augmented form extends a list in place (`xs += ys`, `xs *= n`). */
const EXTENDING_OPERATORS: readonly string[] = Object.freeze(['Add', 'Mult']);

function callSite(receiver: Expression, call: CallNode, attr: string): Site {
  const chain = chainOf(receiver);
  return {
    root: rootName(chain),
    level: chain.links.length,
    key: chain.links[0]?.slice,
    span: call.span,
    receiver,
    form: 'call',
    attr,
    stored: undefined,
    call,
  };
}

function sitesOfCall(call: CallNode, scope: DefScope): readonly Site[] {
  const callee = calleeOf(call, scope);
  if (callee.tag === 'method' && MUTATING_METHODS.includes(callee.attr)) {
    return [callSite(callee.receiver, call, callee.attr)];
  }
  const shuffled =
    callee.tag === 'module' && callee.module === 'random' && callee.member === 'shuffle';
  const argument = call.args.at(0);
  return shuffled && argument !== undefined ? [callSite(argument, call, 'shuffle')] : [];
}

/** Every mutating call anywhere inside the expressions of one statement. */
export function callSitesOf(expressions: readonly Expression[], scope: DefScope): readonly Site[] {
  return expressions
    .flatMap(subexpressions)
    .flatMap((node) => (node.kind === 'Call' ? sitesOfCall(node, scope) : []));
}

function storeSite(
  target: Expression,
  stored: Expression | undefined,
  form: Site['form']
): readonly Site[] {
  if (target.kind !== 'Subscript') {
    return [];
  }
  const chain = chainOf(target);
  return [
    {
      root: rootName(chain),
      level: chain.links.length - 1,
      key: chain.links[0]?.slice,
      span: target.span,
      receiver: target.value,
      form,
      attr: undefined,
      stored,
      call: undefined,
    },
  ];
}

function flatTargets(target: Expression): readonly Expression[] {
  return target.kind === 'Tuple' || target.kind === 'List'
    ? target.elts.flatMap(flatTargets)
    : [target];
}

function assignSites(targets: readonly Expression[], value: Expression): readonly Site[] {
  const single = targets.length === 1 && targets[0]?.kind === 'Subscript';
  return targets
    .flatMap(flatTargets)
    .flatMap((target) => storeSite(target, single ? value : undefined, 'store'));
}

/** `x += y` on a list extends it in place; a number or text on the right, or on the left, cannot. */
function mayExtend(
  operator: string,
  name: Expression | undefined,
  value: Expression,
  scope: DefScope
): boolean {
  if (!EXTENDING_OPERATORS.includes(operator)) {
    return false;
  }
  const own = name === undefined ? 'other' : exprKind(name, scope);
  return !isImmutableKind(own) && exprKind(value, scope) !== 'numeric';
}

function augmentSites(
  target: Expression,
  operator: string,
  value: Expression,
  scope: DefScope
): readonly Site[] {
  if (target.kind === 'Name') {
    return mayExtend(operator, target, value, scope) ? [nameSite(target)] : [];
  }
  const direct = storeSite(target, undefined, 'augment');
  return mayExtend(operator, undefined, value, scope) ? [...direct, ...itemSite(target)] : direct;
}

function nameSite(target: Expression): Site {
  const chain = chainOf(target);
  return {
    root: rootName(chain),
    level: 0,
    key: undefined,
    span: target.span,
    receiver: target,
    form: 'augment',
    attr: undefined,
    stored: undefined,
    call: undefined,
  };
}

function itemSite(target: Expression): readonly Site[] {
  const chain = chainOf(target);
  return [
    {
      root: rootName(chain),
      level: chain.links.length,
      key: chain.links[0]?.slice,
      span: target.span,
      receiver: target,
      form: 'augment',
      attr: undefined,
      stored: undefined,
      call: undefined,
    },
  ];
}

function targetSites(statement: Statement, scope: DefScope): readonly Site[] {
  if (statement.kind === 'Assign') {
    return assignSites(statement.targets, statement.value);
  }
  return statement.kind === 'AugAssign'
    ? augmentSites(statement.target, statement.op, statement.value, scope)
    : [];
}

/** Every place one statement changes a list or dict in place, from its calls and its stores. */
export function statementSites(statement: Statement, scope: DefScope): readonly Site[] {
  return [...callSitesOf(ownExpressions(statement), scope), ...targetSites(statement, scope)];
}
