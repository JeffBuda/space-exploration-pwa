import { describe, expect, it } from 'vitest';
import { SOLDIERING_CIRCUIT_CONFIG } from './config';
import { energizedNodes, SOLDIERING_CIRCUIT_MAX_STEPS, SOLDIERING_CIRCUIT_SIM as sim } from './sim';
import type { SoldieringCircuitInput, SoldieringCircuitSimState } from './types';

const config = SOLDIERING_CIRCUIT_CONFIG;
const swing = (gate: SoldieringCircuitInput['gate']): SoldieringCircuitInput => ({ gate });

/** Plays the swings in `inputs` (by step) for `steps` fixed steps from the start. */
function run(
  inputs: Partial<Record<number, SoldieringCircuitInput>>,
  steps: number
): SoldieringCircuitSimState {
  return Array.from({ length: steps }).reduce<SoldieringCircuitSimState>(
    (state, _, step) => sim.step(config, state, inputs[step] ?? null),
    sim.init(config)
  );
}

const WIN_INPUTS = { 0: swing('G2'), 1: swing('G3'), 2: swing('G4') };

describe('Soldiering sim', () => {
  it('starts routing with G1 on BUS A and the rest on BUS B', () => {
    expect(sim.init(config)).toEqual({
      mode: 'ROUTING',
      step: 0,
      gateThrows: { G1: 1, G2: 0, G3: 0, G4: 0 },
    });
  });

  it('starts with the signal on the safe branch, short of SINK', () => {
    expect(energizedNodes(sim.init(config).gateThrows)).toEqual(['SRC', 'N1_A', 'DEAD_1']);
  });

  it('locks the circuit once G2, G3 and G4 are on BUS A', () => {
    const locked = run(WIN_INPUTS, 3);
    expect(locked).toMatchObject({ mode: 'LOCKED', step: 3 });
    expect(sim.isWin(locked)).toBe(true);
    expect(energizedNodes(locked.gateThrows)).toContain('SINK');
  });

  it('trips a ground fault the moment G1 is swung onto BUS B', () => {
    const faulted = run({ 0: swing('G1') }, 1);
    expect(faulted).toMatchObject({ mode: 'FAULTED' });
    expect(sim.isTerminal(faulted)).toBe(true);
    expect(sim.isWin(faulted)).toBe(false);
  });

  it('dead-ends without a fault when a junction sends the signal to a dead branch', () => {
    const stuck = run({ 0: swing('G2') }, 1);
    expect(stuck.mode).toBe('ROUTING');
    expect(energizedNodes(stuck.gateThrows)).toContain('DEAD_2');
    expect(energizedNodes(stuck.gateThrows)).not.toContain('SINK');
  });

  it('swinging the same gate twice puts it back where it was', () => {
    expect(run({ 0: swing('G2'), 1: swing('G2') }, 2).gateThrows.G2).toBe(0);
  });

  it('times out exactly when the window closes unrouted', () => {
    expect(run({}, SOLDIERING_CIRCUIT_MAX_STEPS - 1).mode).toBe('ROUTING');
    expect(run({}, SOLDIERING_CIRCUIT_MAX_STEPS)).toMatchObject({ mode: 'TIMED_OUT' });
  });

  it('stays put once it has ended', () => {
    const locked = run(WIN_INPUTS, 3);
    expect(sim.step(config, locked, swing('G1'))).toBe(locked);
  });

  it('decodes only a gate index from 0 to 3', () => {
    expect(sim.decodeInput([2])).toEqual({ gate: 'G3' });
    expect([
      sim.decodeInput([4]),
      sim.decodeInput([-1]),
      sim.decodeInput([]),
      sim.decodeInput([1, 1]),
    ]).toEqual([null, null, null, null]);
    expect(sim.encodeInput(swing('G3'))).toEqual([2]);
  });
});
