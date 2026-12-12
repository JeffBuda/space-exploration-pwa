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
];
