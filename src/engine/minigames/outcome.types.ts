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
  | { readonly kind: 'CREDITS'; readonly delta: number };

export interface MinigameOutcomes {
  readonly win: readonly Effect[];
  readonly lose: readonly Effect[];
}

/** The Log lines of a game. `{dest}` stands for the hop destination. */
export interface MinigameLogText {
  readonly category: 'pirates' | 'exploration';
  /** The game begins. */
  readonly entered: string;
  /** The game ends in a win, and the ship goes on with its hop. */
  readonly resumed: string;
  readonly won: string;
  readonly lost: string;
  /** What the d100 alternative means: the end of "Rolled d100: 80 (needed 50+), ...". */
  readonly assistWon: string;
  readonly assistLost: string;
}

/** What the player reads about a game. */
export interface MinigamePresentation {
  /** The HUD title while the game is on screen. */
  readonly title: string;
  readonly log?: MinigameLogText;
}
