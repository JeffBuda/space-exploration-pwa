/** Cargo Snag's binding into the minigame framework. */
import type { GameState } from '@/engine/gameStateMachine.types';
import {
  bindMinigame,
  type MinigameEntry,
  type MinigameOutcomeInfo,
} from '@/engine/minigames/bind';
import { marketAt } from '@/engine/portMarkets';
import { applyOutcome } from '@/engine/minigames/outcome';
import type { Effect } from '@/engine/minigames/outcome.types';
import { cargoSnagConfigFor } from './config';
import { CARGO_SNAG } from './constants';
import { CARGO_SNAG_PARAMS } from './params';
import { CARGO_SNAG_SIM } from './sim';
import { solveCargoSnag } from './solve';
import type { CargoSnagConfig } from './types';

/** A live run starts at the spaceport that prices its element pool, and ends back there. */
const cargoSnagStartable = (state: GameState): boolean => state.gamePhase === 'SPACEPORT_WELCOME';

/** The run counts against its port, whose market prices the pool it hides. */
const cargoSnagEntry = (state: GameState): MinigameEntry => ({
  context: state.currentLocationId,
  subject: state.currentLocationId,
  course: {
    portId: state.currentLocationId,
    listedSymbols: Object.keys(marketAt(state.portMarkets, state.currentLocationId).prices).join(
      ','
    ),
  },
});

/** Both endings return to the port the run launched from. */
const backAtPort: readonly Effect[] = [{ kind: 'RETURN_TO', phase: 'SPACEPORT_WELCOME' }];

/** The config of the settled run; without a key there is nothing to grant from. */
function settledConfig(outcome: MinigameOutcomeInfo | undefined): CargoSnagConfig | undefined {
  return outcome?.key
    ? cargoSnagConfigFor(outcome.key, outcome.setup?.params, outcome.setup?.course)
    : undefined;
}

const isIntegerIndex = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value);

/** Element indices locked in the played final state; undefined when the run was not played out. */
function lockedOf(finalState: unknown): readonly number[] | undefined {
  if (typeof finalState !== 'object' || finalState === null || !('locked' in finalState)) {
    return undefined;
  }
  const locked: unknown = finalState.locked;
  if (!Array.isArray(locked) || !locked.every(isIntegerIndex)) return undefined;
  return locked;
}

/**
 * Symbols a win grants: one unit per triplet the player locked. An assist win played no
 * bays, so it grants the run's first target triplets, the seeded elements it would have had.
 */
function grantedSymbols(outcome: MinigameOutcomeInfo | undefined): readonly string[] {
  const config = settledConfig(outcome);
  if (!config) return [];
  const locked = lockedOf(outcome?.finalState);
  const indices =
    locked ?? config.elements.map((_, index) => index).slice(0, config.targetTriplets);
  return indices.flatMap((index) => {
    const symbol = config.elements.at(index)?.symbol;
    return symbol === undefined ? [] : [symbol];
  });
}

/** A win hauls the matched elements into the hold (one unit each) and back to the port. */
function cargoSnagWin(state: GameState, outcome: MinigameOutcomeInfo): GameState {
  const symbols = grantedSymbols(outcome);
  const items = [...new Set(symbols)].map((symbol) => ({
    symbol,
    quantity: symbols.filter((candidate) => candidate === symbol).length,
  }));
  return applyOutcome(state, [
    ...(items.length > 0
      ? [
          { kind: 'CARGO_GRANT' as const, items },
          { kind: 'MARK_DISCOVERED' as const, symbols: items.map((item) => item.symbol) },
        ]
      : []),
    ...backAtPort,
  ]);
}

/** A loss grants nothing and returns to the port it launched from. */
const cargoSnagLose = (state: GameState): GameState => applyOutcome(state, backAtPort);

export const CARGO_SNAG_BINDING = bindMinigame({
  kind: 'CARGO_SNAG',
  phase: 'MINIGAME',
  assistThreshold: CARGO_SNAG.D100_SUCCESS_THRESHOLD,
  archetype: 'ACTIVITY',
  simRevision: 1,
  triggers: [],
  traits: { cadence: 'IDLE', onBody: false, routeLocked: true, inTransitFamily: false },
  entry: cargoSnagEntry,
  startable: cargoSnagStartable,
  sim: CARGO_SNAG_SIM,
  params: CARGO_SNAG_PARAMS,
  configFor: cargoSnagConfigFor,
  solve: solveCargoSnag,
  onWin: cargoSnagWin,
  onLose: cargoSnagLose,
  presentation: {
    title: 'Cargo Snag',
    log: {
      category: 'exploration',
      entered: 'Cargo Snag began',
      won: 'Cargo Snag locked the cargo',
      lost: 'Cargo Snag ran out of time',
      assistWon: 'it went your way',
      assistLost: 'it did not go your way',
    },
  },
});
