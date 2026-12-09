import type { ParamSpec } from '@/engine/minigames/params';
import { SIGNAL_JAMMER } from './constants';

export const SIGNAL_JAMMER_PARAMS: readonly ParamSpec[] = [
  {
    id: 'tolerancePercent',
    label: 'Lock tolerance',
    unit: '%',
    min: 1,
    max: 50,
    default: SIGNAL_JAMMER.TOLERANCE_PERCENT,
    effect: 'A higher value makes each axis easier to lock onto the carrier.',
  },
];
