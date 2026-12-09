import type { MinigameOracles } from '@/playkit/autopilot/types';
import { registryOf } from '@/engine/engineEnv';
import { MINIGAMES } from '@/engine/minigames/registry';

const registry = registryOf(MINIGAMES);

/** The oracles of every shipped game, for tests and bots that play the whole game. */
export const ORACLES: MinigameOracles = {
  solve: (kind, key) => registry.get(kind)?.solve(key),
};
