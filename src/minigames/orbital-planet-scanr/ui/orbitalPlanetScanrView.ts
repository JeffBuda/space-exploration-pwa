/** Pure readings of a held Scanr final state: the counted scans and the resolution reached. */
import { clarityPercent } from '@/components/celestial/planetField';
import type { OrbitalPlanetScanrConfig } from '../types';

/** Counted scans from a held final state, when it carries them (a played run only). */
export function scansCounted(finalState: unknown): number | undefined {
  if (typeof finalState !== 'object' || finalState === null || !('scanProgress' in finalState)) {
    return undefined;
  }
  const { scanProgress } = finalState;
  return typeof scanProgress === 'number' ? scanProgress : undefined;
}

/** The Results line for a played scan: the resolution it reached. */
export function scanrSummaryLines(
  finalState: unknown,
  config: OrbitalPlanetScanrConfig
): readonly string[] {
  const progress = scansCounted(finalState);
  if (progress === undefined) return [];
  const percent = clarityPercent(progress, config.targetResolutionSteps);
  return [
    `Resolution reached: ${String(percent)}% (${String(progress)} of ${String(config.targetResolutionSteps)} scans).`,
  ];
}
