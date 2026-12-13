import { paramSpec, type ParamSpec } from '@/engine/minigames/params';
import { CORE_IGNITION } from './constants';

const PERCENT_OF_REACTOR = '% of the reactor';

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
  paramSpec(
    'durationSeconds',
    'Ignition window',
    's',
    CORE_IGNITION.DURATION_SECONDS.MIN,
    CORE_IGNITION.DURATION_SECONDS.MAX,
    CORE_IGNITION.DURATION_SECONDS.DEFAULT,
    'A higher value gives more time to bank the burn target.'
  ),
  paramSpec(
    'driftPercent',
    'Gauge drift',
    PERCENT_OF_REACTOR,
    50,
    200,
    100,
    'A higher value makes the gauges wander away from the bands faster.'
  ),
  paramSpec(
    'controlEffectPercent',
    'Control strength',
    PERCENT_OF_REACTOR,
    50,
    200,
    100,
    'A higher value makes each control move its gauges further.'
  ),
  paramSpec(
    'bandWidthPercent',
    'Ignition band width',
    PERCENT_OF_REACTOR,
    50,
    150,
    100,
    'A higher value widens the temperature and density bands that bank ignition.'
  ),
];
