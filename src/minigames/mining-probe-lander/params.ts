import type { ParamSpec } from '@/engine/minigames/params';

export const LANDER_PARAMS: readonly ParamSpec[] = [
  {
    id: 'gravityPercent',
    label: 'Gravity',
    unit: '% of the body',
    min: 25,
    max: 300,
    default: 100,
    effect: 'A higher value pulls the probe down faster, so landings are harder.',
  },
  {
    id: 'safeSpeedPercent',
    label: 'Safe touchdown speed',
    unit: '% of the body',
    min: 25,
    max: 300,
    default: 100,
    effect: 'A higher value forgives a faster touchdown.',
  },
];
