import { describe, expect, it } from 'vitest';
import { orbitalPlanetScanrConfigFor } from './config';
import { ORBITAL_PLANET_SCANR } from './constants';
import { ORBITAL_PLANET_SCANR_BINDING } from './def';
import { ORBITAL_PLANET_SCANR_MAX_STEPS, ORBITAL_PLANET_SCANR_SIM as sim } from './sim';
import type { OrbitalPlanetScanrConfig, OrbitalPlanetScanrSimState } from './types';

const config: OrbitalPlanetScanrConfig = {
  ...orbitalPlanetScanrConfigFor('sim-test'),
  targetResolutionSteps: 2,
  scanGapSteps: 10,
};

function run(scans: readonly number[], steps: number): OrbitalPlanetScanrSimState {
  return Array.from({ length: steps }).reduce<OrbitalPlanetScanrSimState>(
    (state, _, step) => sim.step(config, state, scans.includes(step) ? 'SCAN' : null),
    sim.init(config)
  );
}

describe('Orbital Planet Scanr sim', () => {
  it('runs for ten seconds at 60 Hz', () => {
    expect(ORBITAL_PLANET_SCANR_MAX_STEPS).toBe(600);
  });

  it('starts scanning with no progress', () => {
    expect(sim.init(config)).toEqual({ mode: 'SCANNING', step: 0, scanProgress: 0, readyAt: 0 });
  });

  it('wins on the scan that reaches full resolution', () => {
    expect(run([0, 10], 11)).toMatchObject({ mode: 'WON', scanProgress: 2 });
  });

  it('ignores a scan that comes before the gap has passed', () => {
    expect(run([0, 5], 11)).toMatchObject({ mode: 'SCANNING', scanProgress: 1 });
  });

  it('loses on the timeout when the planet is still blurry', () => {
    expect(run([0], ORBITAL_PLANET_SCANR_MAX_STEPS)).toMatchObject({
      mode: 'LOST',
      scanProgress: 1,
    });
  });

  it('still wins with a scan on the very last step', () => {
    const last = ORBITAL_PLANET_SCANR_MAX_STEPS - 1;
    expect(run([0, last], ORBITAL_PLANET_SCANR_MAX_STEPS)).toMatchObject({ mode: 'WON' });
  });

  it('stays put once it has ended', () => {
    const won = run([0, 10], 11);
    expect(sim.step(config, won, 'SCAN')).toBe(won);
    const lost = run([], ORBITAL_PLANET_SCANR_MAX_STEPS);
    expect(sim.step(config, lost, 'SCAN')).toBe(lost);
  });

  it('decodes only a scan', () => {
    expect(sim.decodeInput([1])).toBe('SCAN');
    expect([sim.decodeInput([2]), sim.decodeInput([]), sim.decodeInput([1, 1])]).toEqual([
      null,
      null,
      null,
    ]);
    expect(sim.encodeInput('SCAN')).toEqual([1]);
  });
});

describe('Orbital Planet Scanr config', () => {
  it('is the same for the same key and params', () => {
    expect(orbitalPlanetScanrConfigFor('a')).toEqual(orbitalPlanetScanrConfigFor('a'));
  });

  it('takes the scans to full resolution from the params, clamped', () => {
    expect(
      orbitalPlanetScanrConfigFor('a', { targetResolutionSteps: 7 }).targetResolutionSteps
    ).toBe(7);
    expect(
      orbitalPlanetScanrConfigFor('a', { targetResolutionSteps: 999 }).targetResolutionSteps
    ).toBe(40);
  });

  it('keeps every planet inside its limits across many keys', () => {
    const { MAX_RINGS, MAX_RING_TILT_DEGREES, PALETTE_COUNT } = ORBITAL_PLANET_SCANR;
    const planets = Array.from({ length: 200 }, (_, i) =>
      orbitalPlanetScanrConfigFor(`k${String(i)}`)
    );
    for (const { planet, scanGapSteps } of planets) {
      expect(planet.rings.length).toBeLessThanOrEqual(MAX_RINGS);
      expect(planet.paletteId).toBeLessThan(PALETTE_COUNT);
      expect(scanGapSteps).toBeGreaterThanOrEqual(ORBITAL_PLANET_SCANR.SCAN_GAP_STEPS.MIN);
      for (const ring of planet.rings) {
        expect(Math.abs(ring.tiltDegrees)).toBeLessThanOrEqual(MAX_RING_TILT_DEGREES);
        expect(ring.outerRadius).toBeLessThan(1000);
      }
    }
    expect(new Set(planets.map((c) => c.planet.rings.length))).toEqual(new Set([0, 1, 2, 3]));
    expect(new Set(planets.map((c) => c.planet.paletteId)).size).toBe(PALETTE_COUNT);
  });

  it('wins with the oracle at the smallest and largest scan counts', () => {
    for (const targetResolutionSteps of [4, 40]) {
      const setup = { params: { targetResolutionSteps } };
      const { solve, judge } = ORBITAL_PLANET_SCANR_BINDING;
      expect(judge('oracle', solve('oracle', setup), setup).won).toBe(true);
    }
  });
});
