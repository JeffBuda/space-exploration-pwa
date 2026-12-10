import { describe, expect, it } from 'vitest';
import { soldieringCircuitConfigFor } from './config';
import { SOLDIERING_CIRCUIT } from './constants';
import { energizedNodes } from './sim';
import { maskOf, throwsOf } from './puzzle';
import type { SoldieringCircuitConfig } from './types';

const KEYS = Array.from({ length: 40 }, (_, i) => `puzzle-key-${String(i)}`);
const GATE_COUNTS = [3, 4, 5, 6];

/** Brute force: every throw of the junctions that locks the circuit without faulting. */
function solutionCount(config: SoldieringCircuitConfig): number {
  return Array.from({ length: 2 ** config.activeGateIds.length }).reduce<number>(
    (count, _, mask) => {
      const nodes = energizedNodes(config.edges, throwsOf(config.activeGateIds, mask));
      return nodes.includes('SINK') && !nodes.includes('FAULT_GND') ? count + 1 : count;
    },
    0
  );
}

/** The masks of every solution, so the opening can be measured against each. */
function solutionMasks(config: SoldieringCircuitConfig): readonly number[] {
  return Array.from({ length: 2 ** config.activeGateIds.length }, (_, mask) => mask).filter(
    (mask) => {
      const nodes = energizedNodes(config.edges, throwsOf(config.activeGateIds, mask));
      return nodes.includes('SINK') && !nodes.includes('FAULT_GND');
    }
  );
}

function taps(from: number, to: number): number {
  return Array.from({ length: 6 }).reduce<number>(
    (count, _, bit) => count + (((from ^ to) >> bit) & 1),
    0
  );
}

describe('Soldiering circuit generator', () => {
  it('opens at least two taps from every solution', () => {
    KEYS.forEach((key) => {
      const config = soldieringCircuitConfigFor(key, { gateCount: 5 });
      const opening = maskOf(config.activeGateIds, config.initialThrows);
      solutionMasks(config).forEach((solution) => {
        expect(taps(opening, solution)).toBeGreaterThanOrEqual(2);
      });
    });
  });

  it.each(GATE_COUNTS)('gives every key one or two solutions with %i junctions', (gateCount) => {
    const counts = KEYS.map((key) => solutionCount(soldieringCircuitConfigFor(key, { gateCount })));
    expect(counts.every((count) => count === 1 || count === 2)).toBe(true);
  });

  it('opens every generated circuit off the win and clear of FAULT_GND and SINK', () => {
    KEYS.forEach((key) => {
      const nodes = energizedNodes(
        soldieringCircuitConfigFor(key).edges,
        soldieringCircuitConfigFor(key).initialThrows
      );
      expect(nodes).not.toContain('FAULT_GND');
      expect(nodes).not.toContain('SINK');
    });
  });

  it('is the same circuit for the same key and a different one for another key', () => {
    expect(soldieringCircuitConfigFor('alpha')).toEqual(soldieringCircuitConfigFor('alpha'));
    expect(soldieringCircuitConfigFor('alpha').edges).not.toEqual(
      soldieringCircuitConfigFor('beta').edges
    );
  });

  it('wires exactly the junctions its gate count asks for, clamped to the range', () => {
    const count = (gateCount: number) =>
      soldieringCircuitConfigFor('k', { gateCount }).activeGateIds.length;
    expect([count(1), count(4), count(9)]).toEqual([
      SOLDIERING_CIRCUIT.MIN_GATES,
      4,
      SOLDIERING_CIRCUIT.MAX_GATES,
    ]);
  });

  it('defaults to the default gate count when no params are given', () => {
    expect(soldieringCircuitConfigFor('k').activeGateIds).toHaveLength(
      SOLDIERING_CIRCUIT.DEFAULT_GATES
    );
  });
});
