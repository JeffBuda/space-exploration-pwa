/**
 * The composition root: the only place that names both the engine and the games it runs.
 * Everything else imports `gameReducer` from here, so the engine stays free of game content.
 */
import { registryOf } from '@/engine/engineEnv';
import { createGameReducer } from '@/engine/gameStateMachine';
import { MINIGAME_DEFS } from '@/minigames';
import { DEVELOPER_BUILD } from '@/lib/developerMode';

export const gameReducer = createGameReducer({
  minigames: registryOf(MINIGAME_DEFS),
  developerMode: DEVELOPER_BUILD,
});
