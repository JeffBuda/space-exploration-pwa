import { describe, expect, it } from 'vitest';
import { soldieringCircuitConfigFor } from '../config';
import { ALL_GATE_IDS } from '../constants';
import { SOLDIERING_CIRCUIT_BINDING } from '../def';
import type { GateThrows } from '../types';
import {
  outcomeLine,
  percentOfWindowLeft,
  secondsLeft,
  soldieringSummaryLines,
} from './circuitView';

describe('Soldiering screen readings', () => {
  it('shows no verdict while the route is open', () => {
    expect(outcomeLine('ROUTING')).toBeNull();
    expect(outcomeLine('FAULTED')).toMatch(/Ground fault/);
    expect(outcomeLine('TIMED_OUT')).toMatch(/Time expired/);
  });

  it('reports the signal reaching SINK on a won held run', () => {
    const config = soldieringCircuitConfigFor('circuit-view-check');
    const finalThrows: GateThrows = SOLDIERING_CIRCUIT_BINDING.solve(
      'circuit-view-check'
    ).events.reduce<GateThrows>((throws, { input: [index] }) => {
      const gate = ALL_GATE_IDS[index ?? -1];
      if (!gate) return throws;
      return { ...throws, [gate]: throws[gate] === 1 ? 0 : 1 };
    }, config.initialThrows);
    const lines = soldieringSummaryLines(
      { kind: 'SOLDIERING_CIRCUIT', context: '', won: true, finalMode: 'LOCKED' },
      { gateThrows: finalThrows },
      config
    );
    expect(lines[0]).toMatch(/the signal reached SINK/);
  });

  it('summarises a held run by the nodes its signal energized', () => {
    const config = soldieringCircuitConfigFor('circuit-view-check');
    const won = {
      kind: 'SOLDIERING_CIRCUIT' as const,
      context: '',
      won: true,
      finalMode: 'LOCKED',
    };
    const lost = {
      kind: 'SOLDIERING_CIRCUIT' as const,
      context: '',
      won: false,
      finalMode: 'TIMED_OUT',
    };
    const lines = soldieringSummaryLines(won, { gateThrows: config.initialThrows }, config);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/nodes energized/);
    expect(soldieringSummaryLines(lost, { gateThrows: 'x' }, config)).toEqual([]);
    expect(soldieringSummaryLines(lost, null, config)).toEqual([]);
    expect(soldieringSummaryLines(lost, {}, config)).toEqual([]);
    expect(soldieringSummaryLines(lost, { gateThrows: {} }, config)).toEqual([]);
    expect(
      soldieringSummaryLines(
        lost,
        { gateThrows: { G1: 2, G2: 1, G3: 0, G4: 1, G5: 0, G6: 1 } },
        config
      )
    ).toEqual([]);
    expect(
      soldieringSummaryLines(
        lost,
        { gateThrows: { G1: 0, G2: 1, G3: 0, G4: 1, G5: 0, G6: 1 } },
        config
      )
    ).toHaveLength(1);
  });

  it('counts the window down in whole seconds and percent', () => {
    const config = { windowSteps: 600 };
    expect(secondsLeft(config, 0)).toBe(10);
    expect(secondsLeft(config, 599)).toBe(1);
    expect(secondsLeft(config, 600)).toBe(0);
    expect(percentOfWindowLeft(config, 150)).toBe(75);
  });
});
