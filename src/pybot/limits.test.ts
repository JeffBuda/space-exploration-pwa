import { describe, expect, it } from 'vitest';
import { PYBOT_LIMITS } from './limits';

/** Charter: PYBOT_LIMITS pins every documented budget (source, instructions, memory, …), is
 * Object.frozen, and every entry is a positive finite integer. Oracle: the documented values in
 * limits.ts itself; the consumers are vm/meter.ts (spend, allocate, copyElements) and
 * vm/memory.ts (measureMemory default budget and maxNesting depth). */

const BUDGET_NAMES: readonly (keyof typeof PYBOT_LIMITS)[] = [
  'maxSourceChars',
  'maxLines',
  'maxLineChars',
  'maxBracketDepth',
  'maxBlockDepth',
  'maxRightNestedTokens',
  'maxChain',
  'instructions',
  'callDepth',
  'allocations',
  'copiedElements',
  'memoryBytes',
  'maxStringChars',
  'maxItems',
  'printLines',
  'printLineChars',
  'maxNesting',
];

describe('PYBOT_LIMITS pins the documented budgets', () => {
  it('is frozen so no tier can edit a budget at module load', () => {
    expect(Object.isFrozen(PYBOT_LIMITS)).toBe(true);
  });

  it('covers every limit entry exactly once', () => {
    expect(BUDGET_NAMES).toEqual(Object.keys(PYBOT_LIMITS));
  });

  it('every entry is a positive finite integer', () => {
    const bad: string[] = [];
    for (const name of BUDGET_NAMES) {
      const value = PYBOT_LIMITS[name];
      if (!(Number.isInteger(value) && Number.isFinite(value) && value > 0)) {
        bad.push(name);
      }
    }
    expect(bad).toEqual([]);
  });

  it('pins every documented value', () => {
    expect(PYBOT_LIMITS.maxSourceChars).toBe(32 * 1024); // 32 KB of source
    expect(PYBOT_LIMITS.maxLines).toBe(2_000);
    expect(PYBOT_LIMITS.maxLineChars).toBe(200);
    expect(PYBOT_LIMITS.maxBracketDepth).toBe(32);
    expect(PYBOT_LIMITS.maxBlockDepth).toBe(16);
    expect(PYBOT_LIMITS.maxRightNestedTokens).toBe(32);
    expect(PYBOT_LIMITS.maxChain).toBe(64);
    expect(PYBOT_LIMITS.instructions).toBe(10_000); // vm/meter.ts: spend
    expect(PYBOT_LIMITS.callDepth).toBe(64);
    expect(PYBOT_LIMITS.allocations).toBe(10_000); // vm/meter.ts: allocateCount / allocate
    expect(PYBOT_LIMITS.copiedElements).toBe(200_000); // vm/meter.ts: copyElements
    expect(PYBOT_LIMITS.memoryBytes).toBe(64 * 1024); // 64 KB; vm/memory.ts: default budget
    expect(PYBOT_LIMITS.maxStringChars).toBe(64 * 1024);
    expect(PYBOT_LIMITS.maxItems).toBe(10_000);
    expect(PYBOT_LIMITS.printLines).toBe(20);
    expect(PYBOT_LIMITS.printLineChars).toBe(200);
    expect(PYBOT_LIMITS.maxNesting).toBe(64); // vm/memory.ts: measureMemory depth
  });
});
