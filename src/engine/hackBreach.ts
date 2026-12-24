/**
 * Breaching a freighter's transponder. The d100 roll is seeded by the run, the bot and how many
 * breaches it has already faced, so the same actions always replay to the same outcome and a plan
 * can show the roll it will make before the player confirms it.
 */
import { createScopedRng, randomIntInclusive } from './codexNaming';
import type { GameState } from './gameStateMachine.types';
import type { HackBotRecord } from './hackBot.types';

/** A breach succeeds when the d100 roll reaches this value (1..100). */
export const HACK_BREACH_THRESHOLD = 50;

export interface BreachRoll {
  readonly roll: number;
  readonly threshold: number;
  readonly succeeded: boolean;
}

export function rollHackBreach(state: GameState, bot: HackBotRecord): BreachRoll {
  const attempt = bot.breachAttempts ?? 0;
  const rng = createScopedRng(`${state.originalSeed}::hack-breach::${bot.id}::${attempt}`);
  const roll = randomIntInclusive(rng, 1, 100);
  return { roll, threshold: HACK_BREACH_THRESHOLD, succeeded: roll >= HACK_BREACH_THRESHOLD };
}

/** The hacked bots and freighters at the node the ship is at. */
export function botsHere(state: GameState): readonly HackBotRecord[] {
  return (state.hackBots ?? []).filter((bot) => bot.currentNodeId === state.currentLocationId);
}
