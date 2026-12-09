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

const config: JammerConfig = { wave: { frequencyTenths: 30, periodMs: 500 }, tolerancePercent: 10 };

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
      periodMs: JAMMER_AXES.period.min,
    });
  });

  it('runs out of window into TIMED_OUT after exactly the window length', () => {
    expect(run({}, JAMMER_MAX_STEPS - 1).mode).toBe('TUNING');
    const out = run({}, JAMMER_MAX_STEPS);
    expect(out).toMatchObject({ mode: 'TIMED_OUT', step: JAMMER_MAX_STEPS });
    expect(sim.isTerminal(out)).toBe(true);
    expect(sim.isWin(out)).toBe(false);
  });

  it('locks both axes inside the tolerance edge (inclusive) and wins', () => {
    const won = run({ 4: [33, 550] }, 10);
    expect(won).toMatchObject({ mode: 'JAMMED', step: 5 });
    expect(sim.isWin(won)).toBe(true);
  });

  it('just outside the edge on either axis keeps tuning', () => {
    expect(run({ 0: [34, 500] }, 3).mode).toBe('TUNING');
    expect(run({ 0: [30, 575] }, 3).mode).toBe('TUNING');
    expect(run({ 0: [27, 450] }, 3).mode).toBe('JAMMED');
    expect(run({ 0: [26, 450] }, 3).mode).toBe('TUNING');
  });

  it('a finished run stays put (absorbing modes)', () => {
    const won = run({ 0: [30, 500] }, 1);
    expect(sim.step(config, won, { frequencyTenths: 10, periodMs: 200 })).toBe(won);
  });

  it('clamps and snaps input to the slider grid', () => {
    const state = run({ 0: [999, 9999] }, 1);
    expect(state).toMatchObject({
      engaged: true,
      frequencyTenths: JAMMER_AXES.frequency.max,
      periodMs: JAMMER_AXES.period.max,
    });
    expect(snapAxis(212, JAMMER_AXES.period)).toBe(200);
    expect(snapAxis(213, JAMMER_AXES.period)).toBe(225);
    expect(snapAxis(-5, JAMMER_AXES.frequency)).toBe(JAMMER_AXES.frequency.min);
  });

  it('a flat jammer locks nothing, even for a degenerate carrier', () => {
    expect(jammerLocks(config.wave, { ...sim.init(config) }, config.tolerancePercent)).toEqual({
      frequency: false,
      period: false,
    });
    expect(isWithinTolerance(5, 0, 10)).toBe(false);
  });

  it('ignores malformed inputs', () => {
    expect(sim.decodeInput([1])).toBeNull();
    expect(sim.decodeInput([1, 2, 3])).toBeNull();
    expect(sim.decodeInput([1.5, 2])).toBeNull();
    expect(sim.decodeInput([Number.NaN, 2])).toBeNull();
    expect(sim.decodeInput([12, 300])).toEqual({ frequencyTenths: 12, periodMs: 300 });
    expect(sim.encodeInput({ frequencyTenths: 12, periodMs: 300 })).toEqual([12, 300]);
  });

  it('seeds a carrier on the target grid, the same for the same key', () => {
    const { wave } = jammerConfigFor('some::key::1');
    expect(jammerConfigFor('some::key::1').wave).toEqual(wave);
    expect(wave.frequencyTenths).toBeGreaterThanOrEqual(JAMMER_AXES.frequency.targetMin);
    expect(wave.frequencyTenths).toBeLessThanOrEqual(JAMMER_AXES.frequency.targetMax);
    expect((wave.periodMs - JAMMER_AXES.period.targetMin) % JAMMER_AXES.period.step).toBe(0);
    const others = new Set(
      Array.from({ length: 30 }, (_, i) => JSON.stringify(jammerConfigFor(`k${String(i)}`)))
    );
    expect(others.size).toBeGreaterThan(20);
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
    const wave = { frequencyTenths: 40, periodMs: 800 };
    const off = { ...wave, engaged: true, frequencyTenths: 42, periodMs: 840 };
    expect(jammerLocks(wave, off, 10)).toEqual({ frequency: true, period: true });
    expect(jammerLocks(wave, off, 1)).toEqual({ frequency: false, period: false });
  });

  it('keeps the window at the configured duration', () => {
    expect(JAMMER_MAX_STEPS).toBe(SIGNAL_JAMMER.DURATION_SECONDS * 60);
  });
});
