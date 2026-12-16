import type { PortMarket, PortQuote } from '@/engine/portMarket.types';
import { marketAt } from '@/engine/portMarkets';
import { ELEMENTS } from '@/lib/elements';

/**
 * TEMPORARY: cargo-snag's listed pool lands in the game/cargo-snag PR, which removes this file.
 * Until then every system lists the whole element table, as main's cargo-snag expects.
 */
const WHOLE_TABLE: Readonly<Record<string, PortQuote>> = Object.fromEntries(
  ELEMENTS.map((element) => [
    element.symbol,
    { bid: element.baselineValue, ask: element.baselineValue + 1 },
  ])
);

export function getPortMarket(systemId: string): PortMarket {
  return marketAt({ [systemId]: WHOLE_TABLE }, systemId);
}
