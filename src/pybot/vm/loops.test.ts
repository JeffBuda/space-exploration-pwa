import { describe, expect, it } from 'vitest';
import type { ConstantNode, ForNode, NameNode, Span, Statement, WhileNode } from '../ast/nodes';
import { DEFAULT_VM_LIMITS } from '../limits';
import { DEFAULT_DEBUG_CONFIG } from './debugTypes';
import { execFor, execWhile } from './loops';
import { emptyMemory } from './memory';
import { evalExpr } from './expressions';
import { runBlock } from './statements';
import type { VmState } from './state';
import { intValue } from './values';
import { seededRandom } from './random/mersenne';

/**
 * Charter (LANGUAGE.md section 2 and the ladder, section 10): the VM runs the else block of a loop only when the loop
 * ends without break, as Python's `while ... else` and `for ... else` do. Check refuses `else` on loops today, so these
 * nodes are built by hand and run through the VM directly. When the ladder adds the form, the same rule holds.
 * Oracle: CPython 3.12 semantics for each shape.
 */

const span: Span = { line: 1, col: 1, endLine: 1, endCol: 2 };

const start: VmState = {
  instructions: 0,
  allocations: 0,
  copied: 0,
  peakStack: 0,
  limits: DEFAULT_VM_LIMITS,
  memory: emptyMemory(),
  importedState: new Map(),
  random: seededRandom(0),
  console: [],
  probeLogs: [],
  debugMode: 'noop',
  debugConfig: DEFAULT_DEBUG_CONFIG,
  debugEvents: [],
  stepsExecuted: 0,
  breakpointsHit: 0,
  frames: [],
  scope: { values: new Map(), locals: null },
  module: new Map(),
  runBlock,
  evaluate: evalExpr,
};

const constant = (value: number): ConstantNode => ({
  kind: 'Constant',
  span,
  literal: { type: 'int', value: BigInt(value) },
});

const returnSeven: readonly Statement[] = [{ kind: 'Return', span, value: constant(7) }];
const breakStatement: readonly Statement[] = [{ kind: 'Break', span }];

const item: NameNode = { kind: 'Name', span, id: 'item', ctx: 'Store' };

describe('while ... else', () => {
  it('runs the else block when the test turns false', () => {
    const node: WhileNode = {
      kind: 'While',
      span,
      test: constant(0),
      body: [],
      orelse: returnSeven,
    };
    expect(execWhile(start, node)).toMatchObject({ tag: 'return', value: intValue(7) });
  });

  it('skips the else block when the loop is left by break', () => {
    const node: WhileNode = {
      kind: 'While',
      span,
      test: constant(1),
      body: breakStatement,
      orelse: returnSeven,
    };
    expect(execWhile(start, node).tag).toBe('next');
  });
});

describe('for ... else', () => {
  it('runs the else block when the items run out', () => {
    const node: ForNode = {
      kind: 'For',
      span,
      target: item,
      iter: { kind: 'Tuple', span, elts: [constant(1), constant(2)], ctx: 'Load' },
      body: [],
      orelse: returnSeven,
    };
    expect(execFor(start, node)).toMatchObject({ tag: 'return', value: intValue(7) });
  });

  it('skips the else block when the loop is left by break', () => {
    const node: ForNode = {
      kind: 'For',
      span,
      target: item,
      iter: { kind: 'Tuple', span, elts: [constant(1), constant(2)], ctx: 'Load' },
      body: breakStatement,
      orelse: returnSeven,
    };
    expect(execFor(start, node).tag).toBe('next');
  });
});
