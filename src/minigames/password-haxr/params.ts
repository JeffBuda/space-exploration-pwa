import type { ParamSpec } from '@/engine/minigames/params';
import { PASSWORD_HAXR } from './constants';

export const PASSWORD_HAXR_PARAMS: readonly ParamSpec[] = [
  {
    id: 'timeLimitSeconds',
    label: 'Cipher time to live',
    unit: 's',
    min: PASSWORD_HAXR.TIME_LIMIT_SECONDS.MIN,
    max: PASSWORD_HAXR.TIME_LIMIT_SECONDS.MAX,
    default: PASSWORD_HAXR.TIME_LIMIT_SECONDS.DEFAULT,
    effect: 'A higher value gives more time to find each letter before the cipher expires.',
  },
  {
    id: 'codeLength',
    label: 'Cipher slots',
    unit: 'slots',
    min: 4,
    max: 8,
    default: PASSWORD_HAXR.CODE_LENGTH,
    effect: 'A higher value asks for more slots to crack inside the same time to live.',
  },
];
