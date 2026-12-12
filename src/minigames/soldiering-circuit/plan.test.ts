import { describe, expect, it } from 'vitest';
import { soldieringCircuitConfigFor } from './config';
import { planRoute } from './plan';
import { SOLDIERING_CIRCUIT_MAX_STEPS, SOLDIERING_CIRCUIT_SIM as sim } from './sim';
import type { SoldieringCircuitConfig, SoldieringCircuitSimState } from './types';

const KEYS = Array.from({ length: 30 }, (_, i) => `plan-key-${String(i)}`);

/** Plays the planned swings one per step, as the sim would receive them from the log. */
function playPlan(config: SoldieringCircuitConfig): SoldieringCircuitSimState {
  const plan = planRoute(config);
  return Array.from({ length: plan.length }).reduce<SoldieringCircuitSimState>(
    (state, _, step) => sim.step(config, state, plan[step]?.input ?? null),
    sim.init(config)
  );
}

describe('Soldiering oracle', () => {
  it.each([3, 4, 5, 6])('locks every sampled circuit with %i junctions', (gateCount) => {
    KEYS.forEach((key) => {
      expect(sim.isWin(playPlan(soldieringCircuitConfigFor(key, { gateCount })))).toBe(true);
    });
  });

  it('needs at most one swing per junction, well inside the window', () => {
    KEYS.forEach((key) => {
      const config = soldieringCircuitConfigFor(key, { gateCount: 6 });
      const plan = planRoute(config);
      expect(plan.length).toBeGreaterThanOrEqual(2);
      expect(plan.length).toBeLessThanOrEqual(config.activeGateIds.length);
      expect(plan.length).toBeLessThan(SOLDIERING_CIRCUIT_MAX_STEPS);
    });
  });
});
