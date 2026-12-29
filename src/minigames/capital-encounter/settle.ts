/** How a Capital Encounter ends: a kill pays a bounty and salvage, a jump costs half the hold, a death all of it. */
import { createScopedRng, randomIntInclusive } from '@/engine/codexNaming';
import type { GameState } from '@/engine/gameStateMachine.types';
import type { MinigameOutcomeInfo } from '@/engine/minigames/bind';
import { applyOutcome } from '@/engine/minigames/outcome';
import type { CargoGrantItem, Effect } from '@/engine/minigames/outcome.types';
import { capitalEncounterConfigFor } from './config';
import { ENEMY_CLASSES } from './constants';
import type { CapitalEncounterConfig } from './types';

const SALVAGE_SALT = 839;
const HOME: readonly Effect[] = [{ kind: 'RETURN_TO', phase: 'STAR_SYSTEM_HUB' }];
/** Final modes that cost the whole hold; any other loss, a jump included, costs half. */
const TOTAL_LOSS_MODES: ReadonlySet<string> = new Set(['DESTROYED', 'STRUCK']);
export const HALF_LOSS_PERCENT = 50;
export const TOTAL_LOSS_PERCENT = 100;

/** The credits a kill pays: the class's bounty times its tier. */
export const bountyOf = (config: CapitalEncounterConfig): number =>
  ENEMY_CLASSES[config.classIndex].bounty * config.tier;

/** The wreck's elements: 2 + tier units drawn from the class's salvage list, by the key. */
export function salvageOf(key: string, config: CapitalEncounterConfig): readonly CargoGrantItem[] {
  const rng = createScopedRng(key, SALVAGE_SALT);
  const pool = ENEMY_CLASSES[config.classIndex].salvage;
  const drawn = Array.from(
    { length: 2 + config.tier },
    () => pool[randomIntInclusive(rng, 0, pool.length - 1)]
  );
  return [...new Set(drawn)].map((symbol) => ({
    symbol,
    quantity: drawn.filter((item) => item === symbol).length,
  }));
}

/** The percent of every cargo stack a loss ending in `finalMode` takes. */
export const lossPercentOf = (finalMode: string | undefined): number =>
  finalMode !== undefined && TOTAL_LOSS_MODES.has(finalMode)
    ? TOTAL_LOSS_PERCENT
    : HALF_LOSS_PERCENT;

/** A kill (or a Quark flip that went well): bounty, salvage, the milestone, then home. */
export function capitalEncounterWin(state: GameState, outcome: MinigameOutcomeInfo): GameState {
  if (outcome.key === undefined) return applyOutcome(state, HOME);
  const config = capitalEncounterConfigFor(outcome.key, outcome.setup?.params);
  const items = salvageOf(outcome.key, config);
  return applyOutcome(state, [
    { kind: 'CREDITS', delta: bountyOf(config) },
    { kind: 'CARGO_GRANT', items },
    { kind: 'MARK_DISCOVERED', symbols: items.map((item) => item.symbol) },
    { kind: 'MILESTONE', counter: 'capitalShipsDestroyedCount' },
    ...HOME,
  ]);
}

/** Any other ending takes cargo by how it ended, then goes home. */
export const capitalEncounterLose = (state: GameState, outcome: MinigameOutcomeInfo): GameState =>
  applyOutcome(state, [{ kind: 'CARGO_LOSS', percent: lossPercentOf(outcome.finalMode) }, ...HOME]);
