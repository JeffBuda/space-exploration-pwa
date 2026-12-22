import { describe, expect, it } from 'vitest';
import type { Span } from '../ast/nodes';
import { DEFAULT_VM_LIMITS, PYBOT_LIMITS } from '../limits';
import { DEFAULT_DEBUG_CONFIG } from './debugTypes';
import { emptyMemory } from './memory';
import { allocate, spend } from './meter';
import type { VmState } from './state';
import { NONE } from './values';
import { seededRandom } from './random/mersenne';

/**
 * Charter (LANGUAGE.md section 8, SPEC.md section 6): every node costs one instruction unless told otherwise; the run
 * faults with BudgetExceeded on the instruction that would pass the limit; each list, tuple or dict created costs one
 * allocation and the run faults with AllocationLimit on the one past the limit; the counters live in the state, so a
 * fault discards them with everything else.
 * Hostile: a state already at the limit, a cost that would overflow it.
 * Oracle: the limits in PYBOT_LIMITS, read directly.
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
  runBlock: () => ({ tag: 'next', state: empty }),
  evaluate: (state) => ({ ok: true, value: NONE, state }),
};

function withCounters(counters: Partial<Pick<VmState, 'instructions' | 'allocations'>>): VmState {
  return { ...empty, ...counters };
}

describe('instruction metering', () => {
  it('charges one instruction for a node by default', () => {
    const charged = spend(empty, span);
    expect(charged.ok && charged.state.instructions).toBe(1);
  });

  it('charges a given cost instead of one', () => {
    const charged = spend(empty, span, 5);
    expect(charged.ok && charged.state.instructions).toBe(5);
  });

  it('spends up to the limit exactly', () => {
    const atLimit = withCounters({ instructions: PYBOT_LIMITS.instructions - 1 });
    const charged = spend(atLimit, span);
    expect(charged.ok && charged.state.instructions).toBe(PYBOT_LIMITS.instructions);
  });

  it('faults with BudgetExceeded on the instruction that would pass the limit', () => {
    const full = withCounters({ instructions: PYBOT_LIMITS.instructions });
    const charged = spend(full, span);
    expect(charged.ok).toBe(false);
    expect(!charged.ok && 'error' in charged && charged.error.kind).toBe('BudgetExceeded');
  });

  it('leaves the state it was given unchanged, so a fault can be rolled back', () => {
    const before = withCounters({ instructions: 7 });
    spend(before, span, 3);
    expect(before.instructions).toBe(7);
  });
});

describe('allocation metering', () => {
  it('charges one allocation for each collection created', () => {
    const charged = allocate(empty, span);
    expect(charged.ok && charged.state.allocations).toBe(1);
  });

  it('allocates up to the limit exactly', () => {
    const atLimit = withCounters({ allocations: PYBOT_LIMITS.allocations - 1 });
    const charged = allocate(atLimit, span);
    expect(charged.ok && charged.state.allocations).toBe(PYBOT_LIMITS.allocations);
  });

  it('faults with AllocationLimit on the allocation past the limit', () => {
    const full = withCounters({ allocations: PYBOT_LIMITS.allocations });
    const charged = allocate(full, span);
    expect(charged.ok).toBe(false);
    expect(!charged.ok && 'error' in charged && charged.error.kind).toBe('AllocationLimit');
  });
});
