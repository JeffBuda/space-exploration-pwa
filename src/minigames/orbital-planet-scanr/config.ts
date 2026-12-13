/** Orbital Planet Scanr's seeded config: the scan pacing and the window. */
import { createScopedRng, randomIntInclusive } from '@/engine/codexNaming';
import { MINIGAME } from '@/engine/constants';
import { resolveParams } from '@/engine/minigames/params';
import type { Params } from '@/engine/minigames/minigame.types';
import { ORBITAL_PLANET_SCANR_PARAMS } from './params';
import type { OrbitalPlanetScanrConfig } from './types';

const SCAN_SALT = 701;
const DEFAULT_PARAMS = resolveParams(ORBITAL_PLANET_SCANR_PARAMS);
/** The config of the attempt identified by `key`, under `params` (the defaults when absent). */
export function orbitalPlanetScanrConfigFor(
  key: string,
  params: Params = DEFAULT_PARAMS
): OrbitalPlanetScanrConfig {
  const resolved = resolveParams(ORBITAL_PLANET_SCANR_PARAMS, params);
  const gap = createScopedRng(key, SCAN_SALT);
  return {
    windowSteps: resolved.durationSeconds * MINIGAME.STEPS_PER_SECOND,
    targetResolutionSteps: resolved.targetResolutionSteps,
    scanGapSteps: randomIntInclusive(gap, resolved.scanGapMinSteps, resolved.scanGapMaxSteps),
  };
}
