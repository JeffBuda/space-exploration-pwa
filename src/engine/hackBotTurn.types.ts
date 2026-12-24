/**
 * The language-blind contract between the freighter stepper and whatever runs a freighter's script.
 * The engine builds a turn input from the freighter's own port, an injected evaluator answers with the
 * command the script chose, and the engine applies it. The engine never learns what language ran.
 */
import type { PyBotFaultSlice, PyBotJsonObject } from './pybot.types';

/** One commodity the freighter's port quotes, per unit in credits. */
export interface HackBotQuote {
  readonly symbol: string;
  readonly bid: number;
  readonly ask: number;
}

/** One lane out of the freighter's port. */
export interface HackBotLane {
  readonly toNodeId: string;
  readonly toName: string;
  readonly distanceLY: number;
  readonly travelSeconds: number;
}

/**
 * The trade loop a freighter's generated script is written from. The script buys `batchQty` of `symbol` at
 * `buyAt`, sells all of it at `sellAt`, and otherwise flies to the next of `stops`, which is a loop.
 */
export interface HackBotLoop {
  readonly stops: readonly string[];
  readonly buyAt: string;
  readonly sellAt: string;
  readonly symbol: string;
  readonly batchQty: number;
}

/** Everything one script run may see: its own port, its lanes and its hold. Never the player's state. */
export interface HackBotTurnInput {
  readonly botId: string;
  readonly nodeId: string;
  readonly nodeName: string;
  readonly cargoSymbol: string | null;
  readonly cargoQty: number;
  readonly capacity: number;
  readonly quotes: readonly HackBotQuote[];
  readonly lanes: readonly HackBotLane[];
  /** The script text this run executes. */
  readonly source: string;
  /**
   * Set only while the freighter runs the script the engine generated for it, unedited. An evaluator may
   * answer from the loop without running `source`, if the answer is the one `source` would give.
   */
  readonly loop?: HackBotLoop;
  readonly memory: PyBotJsonObject;
  /** Scopes this run's random stream: `${seed}:${botId}:turn:${turnIndex}`. */
  readonly rngScope: string;
  readonly turnIndex: number;
}

/** What a script may ask of its freighter. */
export type HackBotCommand =
  | { readonly kind: 'buy'; readonly symbol: string; readonly qty: number }
  | { readonly kind: 'sell'; readonly symbol: string; readonly qty: number }
  | { readonly kind: 'depart'; readonly toNodeId: string };

/** The outcome of one run: a command or `null` to wait, the new memory, or a fault. */
export interface HackBotTurnResult {
  readonly command: HackBotCommand | null;
  readonly memory: PyBotJsonObject;
  readonly fault: PyBotFaultSlice | null;
}

/** Runs one freighter script turn. Pure: the same input always gives the same result. */
export type HackBotTurnEvaluator = (input: HackBotTurnInput) => HackBotTurnResult;
