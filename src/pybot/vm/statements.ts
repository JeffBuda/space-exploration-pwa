import type {
  AssignNode,
  AugAssignNode,
  FunctionDefNode,
  IfNode,
  ReturnNode,
  Span,
  Statement,
} from '../ast/nodes';
import { errorAt, type PyError } from './errors';
import { evalExpr } from './expressions';
import { execFor, execWhile } from './loops';
import { spend } from './meter';
import { binaryOperation } from './operators';
import type { Outcome } from './outcome';
import { bindName, lookupName } from './scope';
import { continueWith, done, type Flow, type Step, type VmState } from './state';
import { assignTarget } from './targets';
import { NONE, truthy, type Value } from './values';

/** Statements that bind names and cost nothing else. */
type BindingNode = Extract<
  Statement,
  { readonly kind: 'Expr' | 'Assign' | 'AugAssign' | 'FunctionDef' }
>;
/** Statements that leave a block or a def. */
type JumpNode = Extract<Statement, { readonly kind: 'Return' | 'Break' | 'Continue' | 'Pass' }>;
/** Statements that hold blocks. */
type CompoundNode = Extract<Statement, { readonly kind: 'If' | 'While' | 'For' }>;

const BINDING_KINDS: readonly Statement['kind'][] = Object.freeze([
  'Expr',
  'Assign',
  'AugAssign',
  'FunctionDef',
]);
const JUMP_KINDS: readonly Statement['kind'][] = Object.freeze([
  'Return',
  'Break',
  'Continue',
  'Pass',
]);
const COMPOUND_KINDS: readonly Statement['kind'][] = Object.freeze(['If', 'While', 'For']);

/** Runs a statement list from the top, stopping at the first break, continue, return or fault. */
export function runBlock(state: VmState, body: readonly Statement[]): Flow {
  return body.reduce<Flow>(
    (flow, statement) => (flow.tag === 'next' ? execStatement(flow.state, statement) : flow),
    { tag: 'next', state }
  );
}

function execStatement(state: VmState, statement: Statement): Flow {
  const charged = spend(state, statement.span);
  return charged.ok
    ? execCharged(charged.state, statement)
    : { tag: 'fault', error: charged.error };
}

function execCharged(state: VmState, statement: Statement): Flow {
  if (isBinding(statement)) {
    return execBinding(state, statement);
  }
  if (isJump(statement)) {
    return execJump(state, statement);
  }
  if (isCompound(statement)) {
    return execCompound(state, statement);
  }
  return { tag: 'fault', error: notYetStatement(statement.span) };
}

function isBinding(statement: Statement): statement is BindingNode {
  return BINDING_KINDS.includes(statement.kind);
}

function isJump(statement: Statement): statement is JumpNode {
  return JUMP_KINDS.includes(statement.kind);
}

function isCompound(statement: Statement): statement is CompoundNode {
  return COMPOUND_KINDS.includes(statement.kind);
}

function execBinding(state: VmState, statement: BindingNode): Flow {
  switch (statement.kind) {
    case 'Expr':
      return continueWith(evalExpr(state, statement.value), (next): Flow => ({
        tag: 'next',
        state: next,
      }));
    case 'Assign':
      return execAssign(state, statement);
    case 'AugAssign':
      return execAugAssign(state, statement);
    case 'FunctionDef':
      return execDefine(state, statement);
  }
}

function execJump(state: VmState, statement: JumpNode): Flow {
  switch (statement.kind) {
    case 'Return':
      return execReturn(state, statement);
    case 'Break':
    case 'Continue':
      return { tag: statement.kind === 'Break' ? 'break' : 'continue', state };
    case 'Pass':
      return { tag: 'next', state };
  }
}

function execCompound(state: VmState, statement: CompoundNode): Flow {
  switch (statement.kind) {
    case 'If':
      return execIf(state, statement);
    case 'While':
      return execWhile(state, statement);
    case 'For':
      return execFor(state, statement);
  }
}

function notYetStatement(span: Span): PyError {
  return errorAt('NotYetSupported', 'PyBot does not run this statement yet', span);
}

function execDefine(state: VmState, definition: FunctionDefNode): Flow {
  return { tag: 'next', state: bindName(state, definition.name, { type: 'function', definition }) };
}

function execReturn(state: VmState, statement: ReturnNode): Flow {
  if (statement.value === null) {
    return { tag: 'return', value: NONE, state };
  }
  return continueWith(evalExpr(state, statement.value), (next, value): Flow => ({
    tag: 'return',
    value,
    state: next,
  }));
}

function execIf(state: VmState, node: IfNode): Flow {
  return continueWith(evalExpr(state, node.test), (next, test) =>
    runBlock(next, truthy(test) ? node.body : node.orelse)
  );
}

function execAssign(state: VmState, node: AssignNode): Flow {
  return continueWith(evalExpr(state, node.value), (next, value): Flow => {
    const bound = node.targets.reduce<Step<null>>(
      (acc, target) => (acc.ok ? assignTarget(acc.state, target, value) : acc),
      done(next, null)
    );
    return bound.ok ? { tag: 'next', state: bound.state } : { tag: 'fault', error: bound.error };
  });
}

function execAugAssign(state: VmState, node: AugAssignNode): Flow {
  const target = node.target;
  if (target.kind !== 'Name') {
    return {
      tag: 'fault',
      error: errorAt('NotYetSupported', 'PyBot can only update a plain name yet', node.span),
    };
  }
  const current = lookupName(state, target.id, target.span);
  if (!current.ok) {
    return { tag: 'fault', error: current.error };
  }
  return continueWith(evalExpr(current.state, node.value), (next, value) =>
    combineAndBind(next, target.id, binaryOperation(node.op, current.value, value, node.span))
  );
}

function combineAndBind(state: VmState, name: string, result: Outcome<Value>): Flow {
  return result.ok
    ? { tag: 'next', state: bindName(state, name, result.value) }
    : { tag: 'fault', error: result.error };
}
