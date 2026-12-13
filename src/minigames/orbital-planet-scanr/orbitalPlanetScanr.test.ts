import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { orbitalPlanetScanrConfigFor } from './config';
import { ORBITAL_PLANET_SCANR } from './constants';
import { ORBITAL_PLANET_SCANR_BINDING } from './def';
import { ORBITAL_PLANET_SCANR_MAX_STEPS, ORBITAL_PLANET_SCANR_SIM as sim } from './sim';
import type { OrbitalPlanetScanrConfig, OrbitalPlanetScanrSimState } from './types';

const config: OrbitalPlanetScanrConfig = {
  windowSteps: 600,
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
  it('caps runs at the longest tunable window', () => {
    expect(ORBITAL_PLANET_SCANR_MAX_STEPS).toBe(1200);
    expect(config.windowSteps).toBe(600);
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
    expect(run([0], config.windowSteps)).toMatchObject({
      mode: 'LOST',
      scanProgress: 1,
    });
  });

  it('still wins with a scan on the very last step', () => {
    const last = config.windowSteps - 1;
    expect(run([0, last], config.windowSteps)).toMatchObject({ mode: 'WON' });
  });

  it('stays put once it has ended', () => {
    const won = run([0, 10], 11);
    expect(sim.step(config, won, 'SCAN')).toBe(won);
    const lost = run([], config.windowSteps);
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

  it('takes the window and the gap range from the params', () => {
    const tuned = orbitalPlanetScanrConfigFor('a', {
      durationSeconds: 7,
      scanGapMinSteps: 3,
      scanGapMaxSteps: 3,
    });
    expect(tuned.windowSteps).toBe(420);
    expect(tuned.scanGapSteps).toBe(3);
    expect(orbitalPlanetScanrConfigFor('a', { durationSeconds: 999 }).windowSteps).toBe(1200);
  });

  it('keeps the scan gap inside its limits across many keys', () => {
    for (let i = 0; i < 200; i += 1) {
      const { scanGapSteps } = orbitalPlanetScanrConfigFor(`k${String(i)}`);
      expect(scanGapSteps).toBeGreaterThanOrEqual(ORBITAL_PLANET_SCANR.SCAN_GAP_STEPS.MIN);
      expect(scanGapSteps).toBeLessThanOrEqual(ORBITAL_PLANET_SCANR.SCAN_GAP_STEPS.MAX);
    }
  });

  it('wins with the oracle at the smallest and largest scan counts', () => {
    for (const targetResolutionSteps of [4, 40]) {
      const setup = { params: { targetResolutionSteps } };
      const { solve, judge } = ORBITAL_PLANET_SCANR_BINDING;
      expect(judge('oracle', solve('oracle', setup), setup).won).toBe(true);
    }
  });

  it('can be started only while orbiting an unscanned body', () => {
    const base = createInitialGameState('orbital-binding');
    const orbiting = {
      ...base,
      gamePhase: 'ORBITING_BODY' as const,
      selectedBodyId: 'sol:p0',
      scannedBodyIds: [] as string[],
    };
    const scanned = { ...orbiting, scannedBodyIds: ['sol:p0'] };
    const elsewhere = { ...orbiting, gamePhase: 'IN_TRANSIT' as const };
    expect(ORBITAL_PLANET_SCANR_BINDING.startable?.(orbiting)).toBe(true);
    expect(ORBITAL_PLANET_SCANR_BINDING.startable?.(scanned)).toBe(false);
    expect(ORBITAL_PLANET_SCANR_BINDING.startable?.(elsewhere)).toBe(false);
  });
});
