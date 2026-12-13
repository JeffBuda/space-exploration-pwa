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
  {
    id: 'elementCount',
    label: 'Elements hidden',
    unit: 'elements',
    min: 4,
    max: CARGO_SNAG.ELEMENT_COUNT,
    default: CARGO_SNAG.ELEMENT_COUNT,
    effect:
      'A higher value hides more different elements among the bays, so matches are harder to track.',
  },
  {
    id: 'surgeBonusTenths',
    label: 'Scanner Surge bonus',
    unit: 'tenths of s',
    min: CARGO_SNAG.SURGE_BONUS_TENTHS.MIN,
    max: CARGO_SNAG.SURGE_BONUS_TENTHS.MAX,
    default: CARGO_SNAG.SURGE_BONUS_TENTHS.DEFAULT,
    effect: 'A higher value makes a Scanner Surge add more time to the window.',
  },
  {
    id: 'mismatchHighlightTenths',
    label: 'Mismatch highlight',
    unit: 'tenths of s',
    min: CARGO_SNAG.MISMATCH_HIGHLIGHT_TENTHS.MIN,
    max: CARGO_SNAG.MISMATCH_HIGHLIGHT_TENTHS.MAX,
    default: CARGO_SNAG.MISMATCH_HIGHLIGHT_TENTHS.DEFAULT,
    effect: 'A higher value keeps a wrong pick lit longer, so a broken chain is easier to read.',
  },
];
