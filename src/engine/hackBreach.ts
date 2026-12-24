/**
 * Breaching a freighter's transponder. The d100 roll is seeded by the run, the bot and how many
 * breaches it has already faced, so the same actions always replay to the same outcome and a plan
 * can show the roll it will make before the player confirms it. Every attempt costs credits, hit or
 * miss.
 */
import { createScopedRng, randomIntInclusive } from './codexNaming';
import type { GameState } from './gameStateMachine.types';
import type { HackBotRecord, LocatedHackBot } from './hackBot.types';
import { locateHackBots } from './hackBotRoute';

/** A breach succeeds when the d100 roll is at or below this value (1..100). */
export const HACK_BREACH_CHANCE_PERCENT = 15;

/** Credits charged for every breach attempt, whether it succeeds or not. */
export const HACK_BREACH_COST_CREDITS = 1000;

export interface BreachRoll {
  readonly roll: number;
  readonly threshold: number;
  readonly succeeded: boolean;
}

export function rollHackBreach(state: GameState, bot: HackBotRecord): BreachRoll {
  const attempt = bot.breachAttempts ?? 0;
  const rng = createScopedRng(`${state.originalSeed}::hack-breach::${bot.id}::${attempt}`);
  const roll = randomIntInclusive(rng, 1, 100);
  return {
    roll,
    threshold: HACK_BREACH_CHANCE_PERCENT,
    succeeded: roll <= HACK_BREACH_CHANCE_PERCENT,
  };
}

/** The freighters docked at the node the ship is at. In transit on a lane there are none. */
export function freightersHere(state: GameState): readonly LocatedHackBot[] {
  if (state.activeHop !== null) return [];
  return locateHackBots(state).filter(
    (bot) => bot.locationNodeId !== null && bot.locationNodeId === state.currentLocationId
  );
}

export function canAffordBreach(state: GameState): boolean {
  return state.credits >= HACK_BREACH_COST_CREDITS;
}
