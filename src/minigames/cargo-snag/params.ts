import type { ParamSpec } from '@/engine/minigames/params';
import { CARGO_SNAG } from './constants';

export const CARGO_SNAG_PARAMS: readonly ParamSpec[] = [
  {
    id: 'timeLimitSeconds',
    label: 'Scan window',
    unit: 's',
    min: CARGO_SNAG.TIME_LIMIT_SECONDS.MIN,
    max: CARGO_SNAG.TIME_LIMIT_SECONDS.MAX,
    default: CARGO_SNAG.TIME_LIMIT_SECONDS.DEFAULT,
    effect: 'A longer window gives more time to find matching elements.',
  },
  {
    id: 'targetTriplets',
    label: 'Triplets to lock',
    unit: 'sets',
    min: CARGO_SNAG.TRIPLETS.MIN,
    max: CARGO_SNAG.TRIPLETS.MAX,
    default: CARGO_SNAG.TRIPLETS.DEFAULT,
    effect: 'A higher value asks for more matched sets before the window closes.',
  },
];
