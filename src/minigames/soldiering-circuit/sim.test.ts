import { describe, expect, it } from 'vitest';
import { SOLDIERING_CIRCUIT_WINDOW_STEPS } from './constants';
import { energizedNodes, SOLDIERING_CIRCUIT_MAX_STEPS, SOLDIERING_CIRCUIT_SIM as sim } from './sim';
import type {
  SoldieringCircuitConfig,
  SoldieringCircuitInput,
  SoldieringCircuitSimState,
} from './types';

/** A hand-wired four-junction circuit, so the rules are tested apart from the generator. */
const config: SoldieringCircuitConfig = {
  windowSteps: SOLDIERING_CIRCUIT_WINDOW_STEPS,
  activeGateIds: ['G1', 'G2', 'G3', 'G4'],
  initialThrows: { G1: 1, G2: 0, G3: 0, G4: 0, G5: 0, G6: 0 },
  edges: [
    { from: 'SRC', to: 'N1_A', requires: { gate: 'G1', position: 1 } },
    { from: 'SRC', to: 'N1_B', requires: { gate: 'G1', position: 0 } },
    { from: 'N1_A', to: 'N2_A', requires: { gate: 'G2', position: 1 } },
    { from: 'N1_A', to: 'DEAD_1', requires: { gate: 'G2', position: 0 } },
    { from: 'N1_B', to: 'FAULT_GND' },
    { from: 'N2_A', to: 'N3_A', requires: { gate: 'G3', position: 1 } },
    { from: 'N2_A', to: 'DEAD_2', requires: { gate: 'G3', position: 0 } },
    { from: 'N3_A', to: 'N4_A', requires: { gate: 'G4', position: 1 } },
    { from: 'N3_A', to: 'DEAD_3', requires: { gate: 'G4', position: 0 } },
    { from: 'N4_A', to: 'SINK' },
  ],
};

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
  it('starts routing from the circuit it is given', () => {
    expect(sim.init(config)).toEqual({
      mode: 'ROUTING',
      step: 0,
      gateThrows: { G1: 1, G2: 0, G3: 0, G4: 0, G5: 0, G6: 0 },
    });
  });

  it('starts with the signal on the safe branch, short of SINK', () => {
    expect(energizedNodes(config.edges, sim.init(config).gateThrows)).toEqual([
      'SRC',
      'N1_A',
      'DEAD_1',
    ]);
  });

  it('locks the circuit once G2, G3 and G4 are on BUS A', () => {
    const locked = run(WIN_INPUTS, 3);
    expect(locked).toMatchObject({ mode: 'LOCKED', step: 3 });
    expect(sim.isWin(locked)).toBe(true);
    expect(energizedNodes(config.edges, locked.gateThrows)).toContain('SINK');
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
    expect(energizedNodes(config.edges, stuck.gateThrows)).toContain('DEAD_2');
    expect(energizedNodes(config.edges, stuck.gateThrows)).not.toContain('SINK');
  });

  it('swinging the same gate twice puts it back where it was', () => {
    expect(run({ 0: swing('G2'), 1: swing('G2') }, 2).gateThrows.G2).toBe(0);
  });

  it('ignores a swing of a junction the circuit does not use', () => {
    const idle = run({ 0: swing('G6') }, 1);
    expect(idle.gateThrows.G6).toBe(0);
    expect(idle.mode).toBe('ROUTING');
  });

  it('times out exactly when the window closes unrouted', () => {
    expect(run({}, SOLDIERING_CIRCUIT_MAX_STEPS - 1).mode).toBe('ROUTING');
    expect(run({}, SOLDIERING_CIRCUIT_MAX_STEPS)).toMatchObject({ mode: 'TIMED_OUT' });
  });

  it('stays put once it has ended', () => {
    const locked = run(WIN_INPUTS, 3);
    expect(sim.step(config, locked, swing('G1'))).toBe(locked);
  });

  it('decodes only a gate index from 0 to 5', () => {
    expect(sim.decodeInput([5])).toEqual({ gate: 'G6' });
    expect([
      sim.decodeInput([6]),
      sim.decodeInput([-1]),
      sim.decodeInput([]),
      sim.decodeInput([1, 1]),
    ]).toEqual([null, null, null, null]);
    expect(sim.encodeInput(swing('G3'))).toEqual([2]);
  });
});
