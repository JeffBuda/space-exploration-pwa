import { describe, expect, it } from 'vitest';
import type { Span } from '../ast/nodes';
import { DEFAULT_VM_LIMITS, PYBOT_LIMITS } from '../limits';
import { DEFAULT_DEBUG_CONFIG } from './debugTypes';
import { emptyMemory } from './memory';
import { copyElements } from './meter';
import { chargeWork, settle, settleSequence } from './natives';
import { evalExpr } from './expressions';
import { runBlock } from './statements';
import type { VmState } from './state';
import { dictValue, intValue, listValue, strValue, tupleValue } from './values';
import { itemCount, oversize } from './sizes';
import { seededRandom } from './random/mersenne';

/**
 * Charter (L1, LANGUAGE.md section 8, PB-127): what a builtin or method costs is one instruction more per 8 items it
 * reads (one per item for a sort); a freshly built list, tuple or dict is one allocation; a copy is charged to its own
 * budget and faults on the element that passes 200,000; results are checked against the 64 KB string cap and the
 * 10,000 item cap, which a dict can only reach by hand-built values because the instruction budget is smaller.
 * Hostile: counters one below the limit, a dict of 10,001 entries, a string of 65,537 characters.
 * Oracle: PYBOT_LIMITS, read directly.
 */

const span: Span = { line: 1, col: 1, endLine: 1, endCol: 2 };

const empty: VmState = {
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

const items = (count: number) => Array.from({ length: count }, () => intValue(0));

describe('work charge', () => {
  it.each([
    [0, 0],
    [1, 1],
    [8, 1],
    [9, 2],
    [80, 10],
  ])('charges %i items as %i instructions', (count, cost) => {
    const charged = chargeWork(empty, [listValue(items(count))], false, span);
    expect(charged.ok && charged.state.instructions).toBe(cost);
  });

  it('charges a sort one instruction per item and reads the largest argument', () => {
    const charged = chargeWork(empty, [listValue(items(10)), strValue('abc')], true, span);
    expect(charged.ok && charged.state.instructions).toBe(10);
  });

  it('faults with BudgetExceeded when the charge passes the limit', () => {
    const nearly = { ...empty, instructions: PYBOT_LIMITS.instructions };
    expect(chargeWork(nearly, [listValue(items(8))], false, span)).toMatchObject({
      ok: false,
      error: { kind: 'BudgetExceeded' },
    });
  });
});

describe('settling a result', () => {
  it('counts a built collection as one allocation and nothing else as none', () => {
    const built = settle(empty, [listValue([])], true, span);
    expect(built.ok && built.state.allocations).toBe(1);
    const plain = settle(empty, [intValue(1)], false, span);
    expect(plain.ok && plain.state.allocations).toBe(0);
  });

  it('faults when a result is past a size cap, before it counts the allocation', () => {
    expect(settle(empty, [strValue('x'.repeat(65537))], true, span)).toMatchObject({
      ok: false,
      error: { kind: 'MemoryLimit' },
    });
  });

  it('charges a new sequence its allocation and the copy of its items', () => {
    const settled = settleSequence(empty, tupleValue(items(7)), span);
    expect(settled.ok && [settled.state.allocations, settled.state.copied]).toEqual([1, 7]);
    const number = settleSequence(empty, intValue(1), span);
    expect(number.ok && number.state.copied).toBe(0);
  });
});

describe('copy budget', () => {
  it('allows exactly the budget and faults on the element past it', () => {
    const limit = PYBOT_LIMITS.copiedElements;
    expect(copyElements(empty, limit, span).ok).toBe(true);
    expect(copyElements({ ...empty, copied: limit }, 1, span)).toMatchObject({
      ok: false,
      error: { kind: 'AllocationLimit' },
    });
  });
});

describe('size caps on hand-built values', () => {
  it('counts the items of every collection and none for a scalar', () => {
    expect(itemCount(dictValue(new Map([['a', intValue(1)]])))).toBe(1);
    expect(itemCount(strValue('abc'))).toBe(0);
  });

  it('refuses a dict of 10,001 entries and allows 10,000', () => {
    const dictOf = (count: number) =>
      dictValue(new Map(Array.from({ length: count }, (_, key) => [key, intValue(0)] as const)));
    expect(oversize(dictOf(10000), span)).toBeUndefined();
    expect(oversize(dictOf(10001), span)).toMatchObject({ kind: 'MemoryLimit' });
  });
});
