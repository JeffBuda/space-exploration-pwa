import type {
  AssignNode,
  FunctionDefNode,
  IfNode,
  ImportFromNode,
  ImportNode,
  ReturnNode,
  Span,
  Statement,
} from '../ast/nodes';
import { evalDefaults } from './arguments';
import { errorAt, type PyError } from './errors';
import { evalExpr } from './expressions';
import { execAugAssign } from './augment';
import { gateStatement } from './debugOps';
import { execImport, execImportFrom } from './imports';
import { execFor, execWhile } from './loops';
import { spend } from './meter';
import { bindName } from './scope';
import {
  continueWith,
  done,
  faulted,
  stepToFlow,
  type Flow,
  type Step,
  type VmState,
} from './state';
import { assignTarget } from './targets';
import { NONE, truthy } from './values';

/** Statements that bind names and cost nothing else. */
type BindingNode = Extract<
  Statement,
  { readonly kind: 'Expr' | 'Assign' | 'AugAssign' | 'FunctionDef' }
>;
/** Statements that leave a block or a def. */
type JumpNode = Extract<Statement, { readonly kind: 'Return' | 'Break' | 'Continue' | 'Pass' }>;
/** Statements that hold blocks. */
type CompoundNode = Extract<Statement, { readonly kind: 'If' | 'While' | 'For' }>;
/** Statements that import a whitelisted module (LANGUAGE.md section 4). */
type ImportStatement = ImportNode | ImportFromNode;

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
const IMPORT_KINDS: readonly Statement['kind'][] = Object.freeze(['Import', 'ImportFrom']);

/** Runs a statement list from the top, stopping at the first break, continue, return or fault. */
export function runBlock(state: VmState, body: readonly Statement[]): Flow {
  return body.reduce<Flow>(
    (flow, statement) => (flow.tag === 'next' ? execStatement(flow.state, statement) : flow),
    { tag: 'next', state }
  );
}

function isUserFrame(state: VmState): boolean {
  return state.frames.length > 0 && state.scope.home !== 'pybot';
}

function execStatement(state: VmState, statement: Statement): Flow {
  const gate = gateStatement(state, statement.span);
  if (gate.pause !== undefined) {
    return { tag: 'paused', pause: gate.pause, state: gate.state };
  }
  const stepped = isUserFrame(gate.state)
    ? { ...gate.state, stepsExecuted: gate.state.stepsExecuted + 1 }
    : gate.state;
  const charged = spend(stepped, statement.span, 1, statement.kind);
  return charged.ok ? execCharged(charged.state, statement) : stepToFlow(charged);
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
  if (isImport(statement)) {
    return execImportStatement(state, statement);
  }
  return faulted(state, notYetStatement(statement.span));
}

function isImport(statement: Statement): statement is ImportStatement {
  return IMPORT_KINDS.includes(statement.kind);
}

function execImportStatement(state: VmState, statement: ImportStatement): Flow {
  const step =
    statement.kind === 'Import' ? execImport(state, statement) : execImportFrom(state, statement);
  return continueWith(step, (next): Flow => ({ tag: 'next', state: next }));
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
  return continueWith(evalDefaults(state, definition.params), (next, defaults): Flow => ({
    tag: 'next',
    state: bindName(next, definition.name, { type: 'function', definition, defaults }),
  }));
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
    return bound.ok ? { tag: 'next', state: bound.state } : stepToFlow(bound);
  });
}
