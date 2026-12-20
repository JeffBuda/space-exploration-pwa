import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { deepFreeze } from '@/test/deepFreeze';
import { LANDER } from './constants';
import { landerConfigFor } from './config';
import { LANDER_MAX_STEPS, LANDER_SIM, landerAltitudeMeters, terrainYAt } from './sim';
import type { LanderConfig, LanderSimState } from './types';
import { replay } from '@/engine/minigames/replay';
import { PROPERTY_RUNS } from '@/test/propertyBudget';

const sim = LANDER_SIM;
const FLAT = LANDER.WORLD_HEIGHT * 0.8;
const config: LanderConfig = {
  terrain: Array.from({ length: LANDER.SEGMENTS + 1 }, () => FLAT),
  pads: [{ x1: 120_000, x2: 280_000, y: FLAT }],
  gravityStep: 47,
  flightSteps: 7200,
  fuelFull: LANDER.FUEL_FULL,
  mainAccelStep: LANDER.MAIN_ACCEL_STEP,
  sideAccelStep: LANDER.SIDE_ACCEL_STEP,
  mainBurnStep: LANDER.MAIN_BURN_STEP,
  sideBurnStep: LANDER.SIDE_BURN_STEP,
  padEdgeTolerance: LANDER.PAD_EDGE_TOLERANCE,
  safeMaxVy: 18_000,
  safeMaxVx: 10_000,
  startX: 200_000,
  startVx: 0,
  startVy: LANDER.START_VY,
  stars: [],
};

const run = (state: LanderSimState, steps: number, input: readonly number[] | null = null) =>
  Array.from({ length: steps }).reduce<LanderSimState>(
    (current, _, i) => sim.step(config, current, i === 0 && input ? sim.decodeInput(input) : null),
    state
  );

const hovering = (patch: Partial<LanderSimState>): LanderSimState => ({
  ...sim.init(config),
  ...patch,
});

describe('Lander sim: terrain', () => {
  it('interpolates between terrain points and clamps outside the world', () => {
    const sloped = { ...config, terrain: config.terrain.map((_, i) => 300_000 + i * 1000) };
    expect(terrainYAt(sloped, 0)).toBe(300_000);
    expect(terrainYAt(sloped, LANDER.WORLD_WIDTH)).toBe(320_000);
    expect(terrainYAt(sloped, 10_000)).toBe(300_500);
    expect(terrainYAt(sloped, -5)).toBe(300_000);
    expect(terrainYAt(sloped, 1e9)).toBe(320_000);
  });

  it('reports altitude in whole metres above the ground, never negative', () => {
    expect(landerAltitudeMeters(config, hovering({ y: FLAT - 14_000 - 22_000 }))).toBe(10);
    expect(landerAltitudeMeters(config, hovering({ y: FLAT + 5000 }))).toBe(0);
  });
});

describe('Lander sim: flight', () => {
  it('starts flying with full fuel and the course start speed', () => {
    expect(sim.init(config)).toMatchObject({
      mode: 'FLYING',
      step: 0,
      fuel: LANDER.FUEL_FULL,
      x: config.startX,
      vy: LANDER.START_VY,
    });
  });

  it('gravity pulls the probe down and drifts it sideways at its entry speed', () => {
    const after = run(hovering({ vx: 3000 }), 10);
    expect(after.vy).toBe(LANDER.START_VY + 10 * config.gravityStep);
    expect(after.x).toBeGreaterThan(config.startX);
  });

  it('holds a pressed thruster until the next input, burning fuel each step', () => {
    const held = run(sim.init(config), 1, [0, 0, 1]);
    expect(held.up).toBe(1);
    const later = run(held, 5);
    expect(later.up).toBe(1);
    expect(later.fuel).toBe(LANDER.FUEL_FULL - 6 * LANDER.MAIN_BURN_STEP);
    expect(later.vy).toBeLessThan(sim.init(config).vy + 6 * config.gravityStep);
    expect(run(later, 1, [0, 0, 0]).up).toBe(0);
  });

  it('side thrusters push opposite ways, and holding both cancels without burning fuel', () => {
    expect(run(sim.init(config), 3, [1, 0, 0]).vx).toBeLessThan(0);
    expect(run(sim.init(config), 3, [0, 1, 0]).vx).toBeGreaterThan(0);
    const both = run(sim.init(config), 3, [1, 1, 0]);
    expect(both.vx).toBe(0);
    expect(both.fuel).toBe(LANDER.FUEL_FULL);
  });

  it('an empty tank means no thrust', () => {
    const dry = run(hovering({ fuel: 0, up: 1, left: 1 }), 3);
    expect(dry.vy).toBe(LANDER.START_VY + 3 * config.gravityStep);
    expect(dry.vx).toBe(0);
    expect(dry.fuel).toBe(0);
  });

  it('ignores junk input: wrong length, non-flags and non-integers', () => {
    for (const junk of [
      [],
      [1],
      [1, 1],
      [2, 0, 0],
      [0.5, 0, 0],
      [0, 0, -1],
      [0, 0, 0, 0],
      [NaN, 0, 0],
    ]) {
      expect(sim.decodeInput(junk)).toBeNull();
    }
    expect(sim.decodeInput([1, 0, 1])).toEqual({ left: 1, right: 0, up: 1 });
  });

  it('round-trips an input through encode and decode', () => {
    const input = { left: 0, right: 1, up: 1 };
    expect(sim.decodeInput(sim.encodeInput(input))).toEqual(input);
  });
});

describe('Lander sim: touchdown', () => {
  const touching = (patch: Partial<LanderSimState>): LanderSimState =>
    run(hovering({ y: FLAT - LANDER.PROBE_FOOT_OFFSET - 100, ...patch }), 2);

  it('lands softly on a pad', () => {
    const landed = touching({ vy: 5000, vx: 2000, x: 200_000 });
    expect(landed.mode).toBe('LANDED');
    expect(sim.isWin(landed)).toBe(true);
    expect(sim.isTerminal(landed)).toBe(true);
    expect(landed.y).toBe(FLAT - LANDER.PROBE_FOOT_OFFSET);
  });

  it('names the crash by cause', () => {
    expect(touching({ vy: 30_000, vx: 0, x: 200_000 }).mode).toBe('CRASHED_IMPACT');
    expect(touching({ vy: 5000, vx: 20_000, x: 200_000 }).mode).toBe('CRASHED_DRIFT');
    expect(touching({ vy: 30_000, vx: 20_000, x: 200_000 }).mode).toBe('CRASHED_IMPACT_DRIFT');
    expect(touching({ vy: 5000, vx: 0, x: 60_000 }).mode).toBe('CRASHED_UNEVEN');
  });

  it('a crash is not a win', () => {
    expect(sim.isWin(touching({ vy: 30_000, x: 200_000 }))).toBe(false);
  });

  it('leaving the landing zone sideways is a crash', () => {
    expect(run(hovering({ x: 15_000, vx: -20_000 }), 5).mode).toBe('CRASHED_OUT_OF_RANGE');
  });

  it('stops at the ceiling instead of climbing out of the world', () => {
    const risen = run(hovering({ y: 0, vy: -50_000, fuel: 0 }), 3);
    expect(risen.y).toBeGreaterThanOrEqual(LANDER.CEILING_Y);
  });

  it('times out when the window closes without a touchdown', () => {
    const high = hovering({ y: LANDER.CEILING_Y, vy: 0, step: config.flightSteps - 1, up: 1 });
    const out = sim.step({ ...config, gravityStep: 0 }, { ...high, up: 0 }, null);
    expect(out.mode).toBe('TIMED_OUT');
    expect(sim.isWin(out)).toBe(false);
  });

  it('a finished run stays put', () => {
    const landed = touching({ vy: 5000, x: 200_000 });
    expect(sim.step(config, landed, { left: 1, right: 0, up: 1 })).toBe(landed);
  });
});

describe('Lander sim: purity and totality', () => {
  it('does not mutate its frozen inputs, and never produces NaN', () => {
    const course = deepFreeze(landerConfigFor('purity::MINING_PROBE_LANDER::b|Unsafe|moon::1'));
    const frozen = deepFreeze(sim.init(course));
    const next = sim.step(course, frozen, { left: 1, right: 0, up: 1 });
    expect(
      Object.values(next).every((value) => typeof value !== 'number' || Number.isFinite(value))
    ).toBe(true);
    expect(frozen.step).toBe(0);
  });

  it('every random input log terminates inside the step cap and never throws', () => {
    const course = landerConfigFor('fuzz::MINING_PROBE_LANDER::b|Safe|planet::1');
    const input = fc.record({
      step: fc.nat(LANDER_MAX_STEPS + 50),
      input: fc.array(fc.integer({ min: -3, max: 3 }), { maxLength: 5 }),
    });
    fc.assert(
      fc.property(
        fc.array(input, { maxLength: 40 }),
        fc.nat(LANDER_MAX_STEPS + 100),
        (events, steps) => {
          const ordered = [...events].sort((a, b) => a.step - b.step);
          const verdict = replay(sim, course, { steps, events: ordered });
          expect(verdict.steps).toBeLessThanOrEqual(LANDER_MAX_STEPS);
          expect(Number.isFinite(verdict.steps)).toBe(true);
        }
      ),
      { numRuns: PROPERTY_RUNS }
    );
  });

  it('an unattended flight (empty log) is lost', () => {
    const course = landerConfigFor('afk::MINING_PROBE_LANDER::b|Safe|planet::1');
    expect(replay(sim, course, { steps: LANDER_MAX_STEPS, events: [] }).won).toBe(false);
  });
});
