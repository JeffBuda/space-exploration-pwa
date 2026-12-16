import type { GameState } from '@/engine/gameStateMachine.types';
import { marketAt } from '@/engine/portMarkets';
import { lookup } from '@/lib/records';

/** The price the port actually quotes for a trade: a BUY pays the ask, a SELL receives the bid. */
export function portQuote(state: GameState, symbol: string, direction: 'BUY' | 'SELL'): number {
  const quote = lookup(marketAt(state.portMarkets, state.currentLocationId).prices, symbol);
  if (!quote) throw new Error(`no port quote for ${symbol} at ${state.currentLocationId}`);
  return direction === 'BUY' ? quote.ask : quote.bid;
}
