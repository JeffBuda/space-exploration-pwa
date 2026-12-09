/** Executable examples: each example phrase parses back to its own intent (INT-002, GRD-032). */

import { describe, expect, it } from 'vitest';
import { fillSlots, matchExamples } from './examples';
import { ledgerIntents } from './ledgerView';

describe('ledger examples', () => {
  it('gives every intent at least one example', () => {
    for (const { key, intent } of ledgerIntents()) {
      expect(intent.examples.length, key).toBeGreaterThan(0);
    }
  });

  it('parses every example back to exactly its own intent', () => {
    for (const { key, intent } of ledgerIntents()) {
      for (const example of intent.examples) {
        expect(matchExamples(fillSlots(example)), example).toEqual([key]);
      }
    }
  });

  it('ignores case and extra spaces', () => {
    expect(matchExamples('  DOCK ')).toEqual(['ENTER_SPACEPORT']);
  });

  it('matches nothing for an unknown phrase', () => {
    expect(matchExamples('make me a sandwich')).toEqual([]);
  });

  it('does not treat regex characters in an example as syntax', () => {
    expect(matchExamples('dock.')).toEqual([]);
  });
});

describe('fillSlots', () => {
  it('replaces each slot with the sample word', () => {
    expect(fillSlots('buy 3 <symbol>', 'Fe')).toBe('buy 3 Fe');
    expect(fillSlots('dock')).toBe('dock');
  });
});
