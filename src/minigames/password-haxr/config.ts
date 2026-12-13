/** Password Haxr's seeded config: the secret code of an attempt. */
import { createScopedRng, randomIntInclusive } from '@/engine/codexNaming';
import { resolveParams } from '@/engine/minigames/params';
import type { Params } from '@/engine/minigames/minigame.types';
import { LETTER_COUNT } from './constants';
import { PASSWORD_HAXR_PARAMS } from './params';
import type { HaxrConfig } from './types';

const CODE_SALT = 801;
const DEFAULT_PARAMS = resolveParams(PASSWORD_HAXR_PARAMS);

/** The config of the attempt identified by `key`, under `params` (the defaults when absent). */
export function haxrConfigFor(key: string, params: Params = DEFAULT_PARAMS): HaxrConfig {
  const rng = createScopedRng(key, CODE_SALT);
  return {
    code: Array.from(
      { length: resolveParams(PASSWORD_HAXR_PARAMS, params).codeLength },
      (): number => randomIntInclusive(rng, 0, LETTER_COUNT - 1)
    ),
    timeLimitSeconds: resolveParams(PASSWORD_HAXR_PARAMS, params).timeLimitSeconds,
  };
}
