import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { MINIGAME } from '@/engine/constants';
import { CORE_IGNITION_PARAMS } from './params';
import { coreIgnitionConfigFor } from './config';
import { CONTROL_ORDER, REACTOR } from './constants';
import { planCoreIgnition, selectOracleControl } from './oracle';
import {
  applyControl,
  CORE_IGNITION_MAX_STEPS,
  CORE_IGNITION_SIM as sim,
  drift,
  qFactorHundredths,
  startGauges,
  stepCoreIgnition,
  toPermille,
} from './sim';
import type { CoreIgnitionConfig, CoreIgnitionInput, CoreIgnitionSimState, Gauges } from './types';
import { PROPERTY_RUNS } from '@/test/propertyBudget';

const config: CoreIgnitionConfig = coreIgnitionConfigFor('sim-test');

function runPlan(
  cfg: CoreIgnitionConfig,
  plan: ReturnType<typeof planCoreIgnition>
): CoreIgnitionSimState {
  return Array.from({ length: CORE_IGNITION_MAX_STEPS }).reduce<CoreIgnitionSimState>(
    (state, _, step) => {
      const hit = plan.find((planned) => planned.step === step);
      return stepCoreIgnition(cfg, state, hit?.input ?? null);
    },
    sim.init(cfg)
  );
}

function idle(cfg: CoreIgnitionConfig, steps: number): CoreIgnitionSimState {
  return Array.from({ length: steps }).reduce<CoreIgnitionSimState>(
    (state) => stepCoreIgnition(cfg, state, null),
    sim.init(cfg)
  );
}

function pressAll(
  cfg: CoreIgnitionConfig,
  control: CoreIgnitionInput,
  steps: number
): CoreIgnitionSimState {
  return Array.from({ length: steps }).reduce<CoreIgnitionSimState>(
    (state) => stepCoreIgnition(cfg, state, control),
    sim.init(cfg)
  );
}

describe('Core Ignition reactor physics', () => {
  it('starts every attempt from the same gauges', () => {
    expect(startGauges()).toEqual(startGauges());
    expect(toPermille(startGauges().plasmaTemp)).toBe(REACTOR.START.plasmaTemp);
  });

  it('applies a control as its permille effect, clamped to the gauge range', () => {
    const next = applyControl(startGauges(), 'INJECT_FUEL');
    expect(toPermille(next.fuelDensity)).toBe(REACTOR.START.fuelDensity + 115);
    const bled = applyControl({ ...startGauges(), wallPressure: 0 }, 'BLEED_PLASMA');
    expect(bled.wallPressure).toBe(0);
  });

  it('drifts a gauge by its per-second rate over one second of steps', () => {
    const idleOne = Array.from({ length: MINIGAME.STEPS_PER_SECOND }).reduce<Gauges>(
      (gauges) => drift(gauges),
      startGauges()
    );
    expect(toPermille(idleOne.plasmaTemp)).toBe(
      REACTOR.START.plasmaTemp + REACTOR.DRIFT_PER_SECOND.plasmaTemp
    );
  });

  it('scores Q at the band peak and loses it under pressure', () => {
    const peak = {
      ...startGauges(),
      plasmaTemp: 720 * 60,
      fuelDensity: 660 * 60,
      wallPressure: 200 * 60,
    };
    expect(qFactorHundredths(peak)).toBe(REACTOR.Q_PEAK);
    const crushed = { ...peak, wallPressure: 990 * 60 };
    expect(qFactorHundredths(crushed)).toBeLessThan(qFactorHundredths(peak));
  });
});

describe('Core Ignition sim', () => {
  it('starts playing with nothing banked', () => {
    expect(sim.init(config)).toMatchObject({ mode: 'PLAYING', step: 0, burnSteps: 0 });
  });

  it('wins once the oracle banks the burn target on the default config', () => {
    const plan = planCoreIgnition(config);
    expect(runPlan(config, plan).mode).toBe('WON');
  });

  it('times out when the window closes with no controls', () => {
    expect(idle(config, CORE_IGNITION_MAX_STEPS).mode).toBe('TIMED_OUT');
  });

  it('breaches when wall pressure is driven to its limit', () => {
    const breached = pressAll(config, 'INJECT_FUEL', CORE_IGNITION_MAX_STEPS);
    expect(breached).toMatchObject({ mode: 'BREACH' });
  });

  it('quenches when the magnet keeps boosting the coil', () => {
    expect(pressAll(config, 'BOOST_MAG_FIELD', CORE_IGNITION_MAX_STEPS).mode).toBe('QUENCH');
  });

  it('stays put once it has ended', () => {
    const won = runPlan(config, planCoreIgnition(config));
    expect(stepCoreIgnition(config, won, 'BLEED_PLASMA')).toBe(won);
  });

  it('wins the oracle at every burn-target corner', () => {
    const corners = CORE_IGNITION_PARAMS.map((spec) => spec.min).concat(
      CORE_IGNITION_PARAMS.map((spec) => spec.max)
    );
    corners.forEach((seconds) => {
      const cfg = coreIgnitionConfigFor('corner', { targetBurnSeconds: seconds });
      expect(runPlan(cfg, planCoreIgnition(cfg)).mode, `${String(seconds)}s`).toBe('WON');
    });
  });

  it('keeps every gauge inside its range and the mode absorbing across random inputs', () => {
    const inputArb = fc.option(fc.constantFrom(...CONTROL_ORDER), { nil: null });
    fc.assert(
      fc.property(fc.array(inputArb, { maxLength: 200 }), (inputs) => {
        const states = inputs.reduce<readonly CoreIgnitionSimState[]>(
          (acc, input) => [
            ...acc,
            stepCoreIgnition(config, acc[acc.length - 1] ?? sim.init(config), input),
          ],
          []
        );
        states.forEach((state) => {
          const values = Object.values(state.gauges);
          expect(
            values.every(
              (value) => value >= 0 && value <= REACTOR.PERMILLE_MAX * MINIGAME.STEPS_PER_SECOND
            )
          ).toBe(true);
          expect(state.burnSteps).toBeLessThanOrEqual(config.targetBurnSteps);
        });
      }),
      { numRuns: PROPERTY_RUNS }
    );
  });

  it('decodes only a control number and encodes it back', () => {
    expect(sim.decodeInput([1])).toBe('INJECT_FUEL');
    expect(sim.decodeInput([4])).toBe('BLEED_PLASMA');
    expect([
      sim.decodeInput([0]),
      sim.decodeInput([5]),
      sim.decodeInput([]),
      sim.decodeInput([1, 1]),
    ]).toEqual([null, null, null, null]);
    expect(sim.encodeInput('PULSE_HEATING')).toEqual([2]);
  });

  it('plans controls only while the reactor is outside its bands', () => {
    expect(selectOracleControl(startGauges())).toBe('PULSE_HEATING');
    expect(selectOracleControl({ ...startGauges(), wallPressure: 900 * 60 })).toBe(
      'BOOST_MAG_FIELD'
    );
  });
});
