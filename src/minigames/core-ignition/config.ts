/** Core Ignition's config. The reactor starts the same every attempt, so only the params shape it. */
import { MINIGAME } from '@/engine/constants';
import { resolveParams } from '@/engine/minigames/params';
import type { Params } from '@/engine/minigames/minigame.types';
import { CORE_IGNITION_PARAMS } from './params';
import type { CoreIgnitionConfig } from './types';

const DEFAULT_PARAMS = resolveParams(CORE_IGNITION_PARAMS);

export function coreIgnitionConfigFor(
  _key: string,
  params: Params = DEFAULT_PARAMS
): CoreIgnitionConfig {
  const seconds = resolveParams(CORE_IGNITION_PARAMS, params).targetBurnSeconds;
  return { targetBurnSteps: seconds * MINIGAME.STEPS_PER_SECOND };
}
