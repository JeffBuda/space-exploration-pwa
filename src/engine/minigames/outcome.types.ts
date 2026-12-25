/** What a game declares about how it ends and how it reads to the player: data, not code. */
import type { GamePhase } from '../gameStateMachine.types';

/** The milestone counters a game may raise by one. */
export type OutcomeCounter =
  'piratesEvadedCount' | 'tradesCompletedCount' | 'safeLandingsCount' | 'frontierEdgesChartedCount';

/**
 * One change a win or a loss makes. The vocabulary is closed and owned by the engine, so a game
 * cannot write arbitrary state and `applyOutcome` is the only place that changes it.
 */
export type Effect =
  | { readonly kind: 'RETURN_TO'; readonly phase: GamePhase }
  | { readonly kind: 'MILESTONE'; readonly counter: OutcomeCounter }
  | { readonly kind: 'ENERGY'; readonly delta: number }
  /** Energy by the safety of the body the ship is at (a Safe body when none is selected). */
  | {
      readonly kind: 'ENERGY_BY_SAFETY';
      readonly delta: Readonly<Record<'Safe' | 'Unsafe', number>>;
    }
  /** The ship starts mining the first minable element of the body it is on, when none is chosen. */
  | { readonly kind: 'DEFAULT_MINING_ELEMENT' }
  /** The body the ship is orbiting counts as scanned, revealing its minable elements. */
  | { readonly kind: 'MARK_BODY_SCANNED' }
  | { readonly kind: 'CREDITS'; readonly delta: number }
  /** Units of named elements added to the cargo hold (the hold is unlimited). */
  | { readonly kind: 'CARGO_GRANT'; readonly items: readonly CargoGrantItem[] }
  /** Elements by symbol become Codex-discovered, as a market buy discovers them. */
  | { readonly kind: 'MARK_DISCOVERED'; readonly symbols: readonly string[] };

/** One element's granted quantity in a `CARGO_GRANT`; non-positive quantities are ignored. */
export interface CargoGrantItem {
  readonly symbol: string;
  readonly quantity: number;
}

export interface MinigameOutcomes {
  readonly win: readonly Effect[];
  readonly lose: readonly Effect[];
}

/** The Log lines of a game. `{dest}` stands for the hop destination and `{body}` for the body the ship is at. */
export interface MinigameLogText {
  readonly category: 'pirates' | 'exploration';
  /** The game begins. */
  readonly entered: string;
  /** The game ends in a win, and the ship goes on with its hop (a game that interrupts one). */
  readonly resumed?: string;
  readonly won: string;
  readonly lost: string;
  /** What the d100 alternative means: the end of "Rolled d100: 80 (needed 50+), ...". */
  readonly assistWon: string;
  readonly assistLost: string;
  /** The same lines for a run that breaches a freighter, which the engine settles itself. */
  readonly breach?: Pick<MinigameLogText, 'entered' | 'won' | 'lost' | 'assistWon' | 'assistLost'>;
}

/** What the player reads about a game. */
export interface MinigamePresentation {
  /** The HUD title while the game is on screen. */
  readonly title: string;
  readonly log?: MinigameLogText;
}
