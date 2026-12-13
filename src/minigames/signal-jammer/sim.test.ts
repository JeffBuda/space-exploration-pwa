import { describe, expect, it } from 'vitest';
import { SIGNAL_JAMMER } from './constants';
import { jammerConfigFor } from './config';
import {
  JAMMER_AXES,
  JAMMER_MAX_STEPS,
  SIGNAL_JAMMER_SIM as sim,
  isWithinTolerance,
  jammerLocks,
  snapAxis,
} from './sim';
import type { JammerConfig, JammerSimState } from './types';

const config: JammerConfig = {
  wave: { frequencyTenths: 30, amplitudePercent: 60 },
  tolerancePercent: 10,
  windowSteps: 600,
  frequencyStepTenths: 1,
  amplitudeStepPercent: 2,
};

function run(inputs: Readonly<Record<number, readonly number[]>>, steps: number): JammerSimState {
  return Array.from({ length: steps }).reduce<JammerSimState>((state, _, step) => {
    const raw = inputs[step];
    return sim.step(config, state, raw ? sim.decodeInput(raw) : null);
  }, sim.init(config));
}

describe('Signal Jammer sim', () => {
  it('starts flat and tuning', () => {
    expect(sim.init(config)).toEqual({
      mode: 'TUNING',
      step: 0,
      engaged: false,
      frequencyTenths: JAMMER_AXES.frequency.min,
      amplitudePercent: JAMMER_AXES.amplitude.min,
    });
  });

  it('has exactly two tunable axes: frequency and amplitude (no period, which frequency already sets)', () => {
    expect(Object.keys(JAMMER_AXES)).toEqual(['frequency', 'amplitude']);
    expect(Object.keys(sim.init(config)).sort()).toEqual([
      'amplitudePercent',
      'engaged',
      'frequencyTenths',
      'mode',
      'step',
    ]);
  });

  it('runs out of window into TIMED_OUT after exactly the window length', () => {
    expect(run({}, config.windowSteps - 1).mode).toBe('TUNING');
    const out = run({}, config.windowSteps);
    expect(out).toMatchObject({ mode: 'TIMED_OUT', step: config.windowSteps });
    expect(sim.isTerminal(out)).toBe(true);
    expect(sim.isWin(out)).toBe(false);
  });

  it('locks both axes at the tolerance edge (inclusive) and wins', () => {
    const won = run({ 4: [33, 66] }, 10);
    expect(won).toMatchObject({ mode: 'JAMMED', step: 5 });
    expect(sim.isWin(won)).toBe(true);
  });

  it('just outside the edge on either axis keeps tuning', () => {
    expect(run({ 0: [34, 60] }, 3).mode).toBe('TUNING');
    expect(run({ 0: [30, 68] }, 3).mode).toBe('TUNING');
    expect(run({ 0: [30, 66] }, 3).mode).toBe('JAMMED');
    expect(run({ 0: [27, 54] }, 3).mode).toBe('JAMMED');
    expect(run({ 0: [26, 54] }, 3).mode).toBe('TUNING');
  });

  it('matching the frequency alone does not win: the amplitude must match too', () => {
    expect(run({ 0: [30, 40] }, 3).mode).toBe('TUNING');
    expect(run({ 0: [30, 90] }, 3).mode).toBe('TUNING');
  });

  it('a finished run stays put (absorbing modes)', () => {
    const won = run({ 0: [30, 60] }, 1);
    expect(sim.step(config, won, { frequencyTenths: 10, amplitudePercent: 10 })).toBe(won);
  });

  it('clamps and snaps input to the slider grid', () => {
    const state = run({ 0: [999, 9999] }, 1);
    expect(state).toMatchObject({
      engaged: true,
      frequencyTenths: JAMMER_AXES.frequency.max,
      amplitudePercent: JAMMER_AXES.amplitude.max,
    });
    expect(snapAxis(42, JAMMER_AXES.amplitude)).toBe(42);
    expect(snapAxis(43, JAMMER_AXES.amplitude)).toBe(44);
    expect(snapAxis(-5, JAMMER_AXES.frequency)).toBe(JAMMER_AXES.frequency.min);
  });

  it('a flat jammer locks nothing, even for a degenerate carrier', () => {
    expect(jammerLocks(config.wave, { ...sim.init(config) }, config.tolerancePercent)).toEqual({
      frequency: false,
      amplitude: false,
    });
    expect(isWithinTolerance(5, 0, 10)).toBe(false);
  });

  it('reports each axis lock on its own', () => {
    const tuned = { engaged: true, frequencyTenths: 30, amplitudePercent: 40 };
    expect(jammerLocks(config.wave, tuned, config.tolerancePercent)).toEqual({
      frequency: true,
      amplitude: false,
    });
    expect(run({ 0: [30, 40] }, 3).mode).toBe('TUNING');
  });

  it('ignores malformed inputs', () => {
    expect(sim.decodeInput([1])).toBeNull();
    expect(sim.decodeInput([1, 2, 3])).toBeNull();
    expect(sim.decodeInput([1.5, 2])).toBeNull();
    expect(sim.decodeInput([Number.NaN, 2])).toBeNull();
    expect(sim.decodeInput([12, 60])).toEqual({ frequencyTenths: 12, amplitudePercent: 60 });
    expect(sim.encodeInput({ frequencyTenths: 12, amplitudePercent: 60 })).toEqual([12, 60]);
  });

  it('seeds a carrier on the target grid, the same for the same key', () => {
    const { wave } = jammerConfigFor('some::key::1');
    expect(jammerConfigFor('some::key::1').wave).toEqual(wave);
    expect(wave.frequencyTenths).toBeGreaterThanOrEqual(JAMMER_AXES.frequency.targetMin);
    expect(wave.frequencyTenths).toBeLessThanOrEqual(JAMMER_AXES.frequency.targetMax);
    expect(wave.amplitudePercent).toBeGreaterThanOrEqual(JAMMER_AXES.amplitude.targetMin);
    expect(wave.amplitudePercent).toBeLessThanOrEqual(JAMMER_AXES.amplitude.targetMax);
    expect(
      (wave.amplitudePercent - JAMMER_AXES.amplitude.targetMin) % JAMMER_AXES.amplitude.step
    ).toBe(0);
    const others = new Set(
      Array.from({ length: 30 }, (_, i) => JSON.stringify(jammerConfigFor(`k${String(i)}`)))
    );
    expect(others.size).toBeGreaterThan(20);
  });

  it('every carrier target can be matched on its slider within the default tolerance', () => {
    for (const axis of [JAMMER_AXES.frequency, JAMMER_AXES.amplitude]) {
      for (let target = axis.targetMin; target <= axis.targetMax; target += axis.step) {
        const reachable = snapAxis(target, axis);
        expect(isWithinTolerance(reachable, target, SIGNAL_JAMMER.TOLERANCE_PERCENT)).toBe(true);
      }
    }
  });

  it('takes its lock tolerance from the params, and the default equals the constant', () => {
    expect(jammerConfigFor('k::1').tolerancePercent).toBe(SIGNAL_JAMMER.TOLERANCE_PERCENT);
    expect(jammerConfigFor('k::1', { tolerancePercent: 25 }).tolerancePercent).toBe(25);
    expect(jammerConfigFor('k::1', { tolerancePercent: 999 }).tolerancePercent).toBe(50);
    expect(jammerConfigFor('k::1', { tolerancePercent: 25 }).wave).toEqual(
      jammerConfigFor('k::1').wave
    );
  });

  it('locks a near miss only under a wider tolerance', () => {
    const wave = { frequencyTenths: 40, amplitudePercent: 60 };
    const off = { ...wave, engaged: true, frequencyTenths: 42, amplitudePercent: 62 };
    expect(jammerLocks(wave, off, 10)).toEqual({ frequency: true, amplitude: true });
    expect(jammerLocks(wave, off, 1)).toEqual({ frequency: false, amplitude: false });
  });

  it('caps the window at the longest tunable duration', () => {
    expect(JAMMER_MAX_STEPS).toBe(SIGNAL_JAMMER.DURATION_SECONDS.MAX * 60);
    expect(jammerConfigFor('k', { durationSeconds: 7 }).windowSteps).toBe(420);
    expect(jammerConfigFor('k', { frequencyStepTenths: 3 }).frequencyStepTenths).toBe(3);
    expect(jammerConfigFor('k', { amplitudeStepPercent: 5 }).amplitudeStepPercent).toBe(5);
  });
});
