/**
 * Breaching a docked freighter is a minigame run: the registry's `FREIGHTER_BREACH` game starts, the
 * attempt is charged on entry, and acknowledging the result hacks the bot (win) or leaves it locked
 * (loss). With no game registered the breach falls back to its seeded d100 roll.
 */
import type { EngineEnv } from './engineEnv';
import type { GameAction, GameState } from './gameStateMachine.types';
import {
  breachTarget,
  chargeBreachAttempt,
  handleHackBotBreach,
} from './gameStateMachine.hackBots';
import { beginMinigame } from './gameStateMachine.minigames';
import { traitsOf } from './phaseTraits';

export function handleHackBotBreachRun(
  env: EngineEnv,
  state: GameState,
  action: GameAction
): GameState {
  if (action.type !== 'HACK_BOT_BREACH') return state;
  const binding = env.minigames.forTrigger(
    'FREIGHTER_BREACH',
    `${state.originalSeed}::FREIGHTER_BREACH`
  );
  if (!binding) return handleHackBotBreach(state, action.payload);
  const target = breachTarget(state, action.payload);
  if (target === undefined || state.minigames.active || traitsOf(state).inTransitFamily) {
    return state;
  }
  const started = beginMinigame(
    env,
    chargeBreachAttempt(state, target),
    binding.kind,
    `breach::${target.id}`
  );
  const { active } = started.minigames;
  if (!active) return state;
  return {
    ...started,
    minigames: {
      ...started.minigames,
      active: {
        ...active,
        subject: target.id,
        breach: { botId: target.id, origin: state.gamePhase },
      },
    },
  };
}
