import { createGameReducer } from '@/engine/gameStateMachine';
import type {
  HackBotCommand,
  HackBotTurnEvaluator,
  HackBotTurnInput,
} from '@/engine/hackBotTurn.types';
import { gameMinigameRegistry } from '@/game/gameReducer';

/** The next command of a stand-in freighter: it trades and moves the way a script would, with no script. */
function nextCommand(input: HackBotTurnInput): HackBotCommand | null {
  const { cargoSymbol, cargoQty, quotes, lanes, turnIndex } = input;
  if (cargoSymbol !== null) {
    const sellable = quotes.some((quote) => quote.symbol === cargoSymbol);
    if (sellable && turnIndex % 2 === 0)
      return { kind: 'sell', symbol: cargoSymbol, qty: cargoQty };
  } else {
    const quote = quotes[turnIndex % quotes.length];
    if (quote !== undefined && turnIndex % 3 !== 0) {
      return { kind: 'buy', symbol: quote.symbol, qty: 1 };
    }
  }
  const lane = lanes[turnIndex % lanes.length];
  return lane === undefined ? null : { kind: 'depart', toNodeId: lane.toNodeId };
}

/** A pure, instant fleet evaluator for suites that probe reducer invariants across many fresh universes. */
export const quickFleetTurns: HackBotTurnEvaluator = (input) => ({
  command: nextCommand(input),
  memory: input.memory,
  fault: null,
});

/**
 * The game reducer with `quickFleetTurns` in place of the real PyBot VM. Fuzz and property suites build
 * thousands of fresh universes, and each one would otherwise pay to run every freighter script cold.
 * The real VM stays covered by `hackBotAutomation.integration.test.ts` and `pybotFreighterRunner.test.ts`.
 */
export const quickFleetReducer = createGameReducer({
  minigames: gameMinigameRegistry,
  hackBotTurns: quickFleetTurns,
});
