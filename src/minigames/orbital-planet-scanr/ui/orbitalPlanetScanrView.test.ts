import { describe, expect, it } from 'vitest';
import { orbitalPlanetScanrConfigFor } from '../config';
import { scansCounted, scanrSummaryLines } from './orbitalPlanetScanrView';

const config = orbitalPlanetScanrConfigFor('view-check');

describe('Orbital Planet Scanr held readings', () => {
  it('reads the counted scans from a held final state, when it carries them', () => {
    expect(scansCounted({ scanProgress: 7 })).toBe(7);
    expect(scansCounted({ scanProgress: '7' })).toBeUndefined();
    expect(scansCounted(null)).toBeUndefined();
    expect(scansCounted({})).toBeUndefined();
  });

  it('summarises the resolution reached, and nothing without a played final state', () => {
    expect(scanrSummaryLines({ scanProgress: 18 }, config)).toEqual([
      'Resolution reached: 100% (18 of 18 scans).',
    ]);
    expect(scanrSummaryLines(undefined, config)).toEqual([]);
  });
});
