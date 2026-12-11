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
    effect: 'A higher value asks for more scans inside the same 10 seconds.',
  },
];
