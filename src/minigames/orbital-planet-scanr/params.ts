import type { ParamSpec } from '@/engine/minigames/params';
import { ORBITAL_PLANET_SCANR } from './constants';

export const ORBITAL_PLANET_SCANR_PARAMS: readonly ParamSpec[] = [
  {
    id: 'targetResolutionSteps',
    label: 'Scans to full resolution',
    unit: 'scans',
    min: 4,
    max: 40,
    default: ORBITAL_PLANET_SCANR.TARGET_RESOLUTION_STEPS,
    effect: 'A higher value asks for more scans inside the same window.',
  },
  {
    id: 'durationSeconds',
    label: 'Scan window',
    unit: 's',
    min: ORBITAL_PLANET_SCANR.DURATION_SECONDS.MIN,
    max: ORBITAL_PLANET_SCANR.DURATION_SECONDS.MAX,
    default: ORBITAL_PLANET_SCANR.DURATION_SECONDS.DEFAULT,
    effect: 'A higher value gives more time to reach full resolution.',
  },
  {
    id: 'scanGapMinSteps',
    label: 'Minimum scan gap',
    unit: 'steps',
    min: 1,
    max: ORBITAL_PLANET_SCANR.SCAN_GAP_STEPS.MAX,
    default: ORBITAL_PLANET_SCANR.SCAN_GAP_STEPS.MIN,
    effect: 'A higher value slows the fastest pace at which scans can count.',
  },
  {
    id: 'scanGapMaxSteps',
    label: 'Maximum scan gap',
    unit: 'steps',
    min: ORBITAL_PLANET_SCANR.SCAN_GAP_STEPS.MIN,
    max: 8,
    default: ORBITAL_PLANET_SCANR.SCAN_GAP_STEPS.MAX,
    effect: 'A higher value lets a run draw a slower pace at which scans can count.',
  },
];
