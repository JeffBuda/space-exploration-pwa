/** Spaceport market quotes: the elements a port trades and its Credit bid and ask. */
import type { PeriodicElement } from './element.types';

export interface PortQuote {
  /** What the port pays the ship per unit: the player's sell price. */
  readonly bid: number;
  /** What the port charges the ship per unit: the player's buy price. Always above `bid`. */
  readonly ask: number;
}

export type PortPrice = PeriodicElement & PortQuote;

/** A Spaceport's market joined with element data, as the rest of the game reads it. */
export interface PortMarket {
  readonly systemId: string;
  /** The elements this port trades, keyed by symbol in atomic-number order. */
  readonly prices: Readonly<Record<string, PortPrice>>;
}

/**
 * The stored form of every Spaceport's market: per system, only each listed element's quote,
 * keyed by symbol in atomic-number order. Element data is joined back in by `marketAt`.
 * Systems without a Spaceport have no entry.
 */
export type PortListings = Readonly<Record<string, Readonly<Record<string, PortQuote>>>>;
