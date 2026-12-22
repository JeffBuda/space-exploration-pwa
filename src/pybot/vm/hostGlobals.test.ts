import { describe, expect, it } from 'vitest';
import type { Span } from '../ast/nodes';
import { DEFAULT_VM_LIMITS, PYBOT_LIMITS } from '../limits';
import { DEFAULT_DEBUG_CONFIG } from './debugTypes';
import { lookupHosted } from './hostGlobals';
import { emptyMemory } from './memory';
import { seededRandom } from './random/mersenne';
import type { VmState } from './state';
import { evalExpr } from './expressions';
import { runBlock } from './statements';
import { intValue, listValue, NONE, recordValue, type Value } from './values';

/**
 * Charter S3-1, the host hook of the VM (SPEC.md section 9, PB-053): a host global is charged once, on its first read in
 * a run, against the allocation budget. Hostile: a global that would take the run past its budget faults with
 * AllocationLimit. Oracle: PYBOT_LIMITS.allocations and the counts the builder gives.
 */

const span: Span = { line: 1, col: 1, endLine: 1, endCol: 2 };

const shipLike: Value = recordValue('ship', new Map([['route', listValue([intValue(1)])]]));

const noQuery = (): Value => NONE;

function stateWith(overrides: Partial<VmState>): VmState {
  return {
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
    ...overrides,
  };
}

describe('charter S3-1: a host global is charged once, on its first read', () => {
  it('charges the record and its list, then reads the same name for free', () => {
    const hosted = {
      scope: (name: string) => (name === 'ship' ? shipLike : undefined),
      built: new Set<string>(),
      query: noQuery,
    };
    const first = lookupHosted(stateWith({ hosted }), 'ship', span);
    expect(first?.ok).toBe(true);
    if (first?.ok !== true) {
      throw new Error('the first read should succeed');
    }
    expect(first.state.allocations).toBe(2);
    expect(first.state.hosted?.built.has('ship')).toBe(true);
    const second = lookupHosted(first.state, 'ship', span);
    expect(second?.ok && second.state.allocations).toBe(2);
  });

  it('returns nothing for a name the host does not have, and charges nothing', () => {
    const hosted = { scope: () => undefined, built: new Set<string>(), query: noQuery };
    expect(lookupHosted(stateWith({ hosted }), 'finances', span)).toBeUndefined();
  });

  it('returns nothing in a run with no host', () => {
    expect(lookupHosted(stateWith({}), 'ship', span)).toBeUndefined();
  });

  it('faults with AllocationLimit when the global would take the run past its budget', () => {
    const hosted = { scope: () => shipLike, built: new Set<string>(), query: noQuery };
    const near = stateWith({ hosted, allocations: PYBOT_LIMITS.allocations });
    const step = lookupHosted(near, 'ship', span);
    expect(step?.ok).toBe(false);
    if (step?.ok !== false || !('error' in step)) {
      throw new Error('the read should fault');
    }
    expect(step.error.kind).toBe('AllocationLimit');
  });
});
