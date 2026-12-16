/**
 * (B) Market pricing invariants.
 *
 * - Every quote returned by `getPortMarket` (sol, and any seeded system id)
 *   has an integer bid >= 0 and an ask >= bid.
 * - BUY then SELL the same quantity at the same port never increases credits
 *   (the spread cannot be arbitraged), and round-trips leave the hold empty.
 *
 * Pure engine only: no React / DOM, no `Date.now()` / `Math.random()`.
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { gameReducer } from '@/game/gameReducer';
import { type GameAction } from './gameStateMachine';
import { deepFreeze } from '@/test/deepFreeze';
import { marketState } from '@/test/gameFixtures';
import { getPortMarket } from '@/lib/market';
import { generateUniverseFromSeed } from './universeGenerator';

const PORT_ID = 'sol';
const NUM_RUNS = 200;
const FUZZ_SEED = Number(process.env.FUZZ_SEED ?? 20261209);
const fcOptions = { numRuns: NUM_RUNS, seed: FUZZ_SEED } as const;

interface Quote {
  readonly symbol: string;
  readonly bid: number;
  readonly ask: number;
  readonly atomicNumber: number;
}

const QUOTES: readonly Quote[] = Object.entries(getPortMarket(marketState(), PORT_ID).prices).map(
  ([symbol, quote]) => ({
    symbol,
    atomicNumber: quote.atomicNumber,
    bid: quote.bid,
    ask: quote.ask,
  })
);

const BUY_CREDITS = 1_000_000; // always enough to cover the bounded buy quantities below

function tradeAction(direction: 'BUY' | 'SELL', quote: Quote, quantity: number): GameAction {
  return {
    type: 'EXECUTE_TRADE',
    payload: {
      direction,
      symbol: quote.symbol,
      quantity,
      price: direction === 'BUY' ? quote.ask : quote.bid,
      atomicNumber: quote.atomicNumber,
    },
  };
}

describe('market quotes', () => {
  it('every sol quote has an integer bid >= 0 and ask >= bid', () => {
    for (const quote of QUOTES) {
      expect(Number.isInteger(quote.bid) && quote.bid >= 0).toBe(true);
      expect(Number.isInteger(quote.ask) && quote.ask >= quote.bid).toBe(true);
    }
  });

  it('every port of any seeded universe quotes integer bid >= 0 and ask >= bid', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 12 }), (seed) => {
        const world = generateUniverseFromSeed(seed);
        const ports = Object.values(world.universeNodes).filter((node) => node.hasSpaceport);
        for (const port of ports) {
          for (const quote of Object.values(getPortMarket(world, port.id).prices)) {
            expect(Number.isInteger(quote.bid) && quote.bid >= 0).toBe(true);
            expect(Number.isInteger(quote.ask) && quote.ask >= quote.bid).toBe(true);
          }
        }
      }),
      { ...fcOptions, numRuns: 20 }
    );
  });
});

describe('buy-then-sell spread', () => {
  it('BUY then SELL the same quantity at the same port never increases credits', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...QUOTES),
        fc.integer({ min: 1, max: 20 }),
        (quote, quantity) => {
          const pre = deepFreeze(marketState({ credits: BUY_CREDITS }));

          const buy = gameReducer(pre, tradeAction('BUY', quote, quantity));
          const buyCost = Math.floor(quote.ask * quantity);
          expect(buy.credits).toBe(pre.credits - buyCost);
          expect(buy.cargo[quote.symbol]).toBe(quantity);

          const sell = gameReducer(buy, tradeAction('SELL', quote, quantity));
          const sellPayout = Math.floor(quote.bid * quantity);
          expect(sell.credits).toBe(buy.credits + sellPayout);
          // The spread cannot be arbitraged: bid <= ask means credits never grow.
          expect(sell.credits).toBeLessThanOrEqual(pre.credits);
          expect(sell.credits).toBeGreaterThanOrEqual(0);
          // Hold is empty again: the sold stack is removed entirely.
          expect(quote.symbol in sell.cargo).toBe(false);
          expect(sell.cargo[quote.symbol] ?? 0).toBe(0);
        }
      ),
      fcOptions
    );
  });
});
