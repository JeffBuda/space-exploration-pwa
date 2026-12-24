/**
 * Reading the fleet. A freighter's place is state, not a clock: it is docked at `nodeId`, or flying a
 * `leg` that its script's `depart` command started.
 */
import type { GameState } from './gameStateMachine.types';
import type { HackBotRecord, LocatedHackBot } from './hackBot.types';
import { armedScriptOf } from './hackBotExecutor';
import { defaultScriptOf } from './hackBotTemplates';

export function hackBotsOf(state: GameState): readonly HackBotRecord[] {
  return state.hackBots ?? [];
}

/** The node a freighter is docked at, or `null` while it is on a lane. */
export function dockedNodeOf(bot: Pick<HackBotRecord, 'nodeId' | 'leg'>): string | null {
  return bot.leg === null ? bot.nodeId : null;
}

/** Every freighter with its current node and its scripts. */
export function locateHackBots(state: GameState): readonly LocatedHackBot[] {
  return hackBotsOf(state).map((bot) => ({
    ...bot,
    locationNodeId: dockedNodeOf(bot),
    defaultScriptSource: defaultScriptOf(bot, state),
    armedScriptSource: armedScriptOf(bot, state),
  }));
}
