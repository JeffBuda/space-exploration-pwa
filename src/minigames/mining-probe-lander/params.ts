import { paramSpec, type ParamSpec } from '@/engine/minigames/params';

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
  paramSpec(
    'flightSeconds',
    'Flight ceiling',
    's',
    60,
    135,
    120,
    'A higher value gives the probe more time to line up before the flight window closes.'
  ),
  paramSpec(
    'fuelPercent',
    'Thruster fuel',
    '% of full',
    50,
    200,
    100,
    'A higher value gives the probe more thrust reserve for corrections.'
  ),
  paramSpec(
    'thrusterPercent',
    'Thruster strength',
    '% of the probe',
    50,
    200,
    100,
    'A higher value makes every thruster push (and burn fuel) harder.'
  ),
  paramSpec(
    'padTolerancePercent',
    'Pad edge tolerance',
    '% of the pad edge',
    50,
    200,
    100,
    'A higher value forgives feet that overhang a pad edge slightly.'
  ),
  paramSpec(
    'startSpeedPercent',
    'Start drift',
    '% of the approach',
    50,
    150,
    100,
    'A higher value releases the probe with more sideways drift to cancel.'
  ),
];
