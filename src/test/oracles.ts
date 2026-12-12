import type { MinigameOracles } from '@/playkit/autopilot/types';
import { registryOf } from '@/engine/engineEnv';
import { MINIGAME_DEFS } from '@/minigames';

/** The registry of every shipped game, for tests that read or drive a state through playkit. */
export const REGISTRY = registryOf(MINIGAME_DEFS);

/** The oracles of every shipped game, for tests and bots that play the whole game. */
export const ORACLES: MinigameOracles = {
  solve: (kind, key, setup) => REGISTRY.get(kind)?.solve(key, setup),
};
