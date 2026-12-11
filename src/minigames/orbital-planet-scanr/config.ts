/** Orbital Planet Scanr's seeded config: the scan pacing. */
import { createScopedRng, randomIntInclusive } from '@/engine/codexNaming';
import { resolveParams } from '@/engine/minigames/params';
import type { Params } from '@/engine/minigames/minigame.types';
import { ORBITAL_PLANET_SCANR } from './constants';
import { ORBITAL_PLANET_SCANR_PARAMS } from './params';
import type { OrbitalPlanetScanrConfig } from './types';

const SCAN_SALT = 701;
const DEFAULT_PARAMS = resolveParams(ORBITAL_PLANET_SCANR_PARAMS);
/** The config of the attempt identified by `key`, under `params` (the defaults when absent). */
export function orbitalPlanetScanrConfigFor(
  key: string,
  params: Params = DEFAULT_PARAMS
): OrbitalPlanetScanrConfig {
  const gap = createScopedRng(key, SCAN_SALT);
  return {
    targetResolutionSteps: resolveParams(ORBITAL_PLANET_SCANR_PARAMS, params).targetResolutionSteps,
    scanGapSteps: randomIntInclusive(
      gap,
      ORBITAL_PLANET_SCANR.SCAN_GAP_STEPS.MIN,
      ORBITAL_PLANET_SCANR.SCAN_GAP_STEPS.MAX
    ),
  };
}
