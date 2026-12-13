import type { ParamSpec } from '@/engine/minigames/params';
import { CORE_IGNITION } from './constants';

export const CORE_IGNITION_PARAMS: readonly ParamSpec[] = [
  {
    id: 'targetBurnSeconds',
    label: 'Burn target',
    unit: 's',
    min: CORE_IGNITION.TARGET_BURN_SECONDS.MIN,
    max: CORE_IGNITION.TARGET_BURN_SECONDS.MAX,
    default: CORE_IGNITION.TARGET_BURN_SECONDS.DEFAULT,
    effect: 'Seconds of net-positive ignition needed inside the window.',
  },
  {
    id: 'durationSeconds',
    label: 'Ignition window',
    unit: 's',
    min: CORE_IGNITION.DURATION_SECONDS.MIN,
    max: CORE_IGNITION.DURATION_SECONDS.MAX,
    default: CORE_IGNITION.DURATION_SECONDS.DEFAULT,
    effect: 'A higher value gives more time to bank the burn target.',
  },
  {
    id: 'driftPercent',
    label: 'Gauge drift',
    unit: '% of the reactor',
    min: 50,
    max: 200,
    default: 100,
    effect: 'A higher value makes the gauges wander away from the bands faster.',
  },
  {
    id: 'controlEffectPercent',
    label: 'Control strength',
    unit: '% of the reactor',
    min: 50,
    max: 200,
    default: 100,
    effect: 'A higher value makes each control move its gauges further.',
  },
  {
    id: 'bandWidthPercent',
    label: 'Ignition band width',
    unit: '% of the reactor',
    min: 50,
    max: 150,
    default: 100,
    effect: 'A higher value widens the temperature and density bands that bank ignition.',
  },
];
