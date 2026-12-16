/**
 * EXECUTE_TRADE only trades what the docked Spaceport lists: an unlisted element is refused
 * on buy and on sell, at any price, while the same element still trades at a port that lists it.
 */
import { describe, expect, it } from 'vitest';
import { gameReducer } from '@/game/gameReducer';
import { ELEMENTS } from '@/lib/elements';
import { FIXTURE_SEED } from '@/test/gameFixtures';
import { createInitialGameState, type GameAction, type GameState } from './gameStateMachine';
import { marketAt } from './portMarkets';

const BUY_CREDITS = 1_000_000;

function dockedAt(systemId: string, overrides: Partial<GameState> = {}): GameState {
  return {
    ...createInitialGameState(FIXTURE_SEED),
    gamePhase: 'SPACEPORT_MARKET',
    currentLocationId: systemId,
    credits: BUY_CREDITS,
    cargo: {},
    ...overrides,
  };
}

function trade(
  direction: 'BUY' | 'SELL',
  symbol: string,
  atomicNumber: number,
  quantity: number,
  price: number
): GameAction {
  return { type: 'EXECUTE_TRADE', payload: { direction, symbol, quantity, price, atomicNumber } };
}

const universeOf = () => createInitialGameState(FIXTURE_SEED);

/** An element one Spaceport lists and another does not, with the two ports' ids. */
function listedHere(): { symbol: string; atomicNumber: number; port: string; other: string } {
  const { portMarkets } = universeOf();
  const ports = Object.keys(portMarkets);
  for (const port of ports) {
    for (const other of ports) {
      const unlisted = ELEMENTS.find(
        (element) =>
          element.symbol in marketAt(portMarkets, port).prices &&
          !(element.symbol in marketAt(portMarkets, other).prices)
      );
      if (unlisted && port !== other) {
        return { symbol: unlisted.symbol, atomicNumber: unlisted.atomicNumber, port, other };
      }
    }
  }
  throw new Error('expected a universe where two Spaceports list different elements');
}

function unlistedAt(systemId: string): { symbol: string; atomicNumber: number } {
  const { portMarkets } = universeOf();
  const element = ELEMENTS.find((el) => !(el.symbol in marketAt(portMarkets, systemId).prices));
  if (!element) throw new Error(`expected ${systemId} to leave some element unlisted`);
  return { symbol: element.symbol, atomicNumber: element.atomicNumber };
}

describe('EXECUTE_TRADE at a Spaceport', () => {
  it('buys a listed element at the port ask', () => {
    const state = dockedAt('sol');
    const [quote] = Object.values(marketAt(state.portMarkets, 'sol').prices);
    const next = gameReducer(state, trade('BUY', quote.symbol, quote.atomicNumber, 1, quote.ask));
    expect(next.cargo[quote.symbol]).toBe(1);
    expect(next.credits).toBe(BUY_CREDITS - quote.ask);
  });

  it('refuses to buy an element the port does not list, at any price', () => {
    const state = dockedAt('sol');
    const missing = unlistedAt('sol');
    for (const price of [0, 1, 10, 1_000_000]) {
      const next = gameReducer(state, trade('BUY', missing.symbol, missing.atomicNumber, 1, price));
      expect(next.cargo).toEqual({});
      expect(next.credits).toBe(BUY_CREDITS);
    }
  });

  it('refuses to sell an element the port does not list, even when the hold has it', () => {
    const missing = unlistedAt('sol');
    const state = dockedAt('sol', { cargo: { [missing.symbol]: 3 } });
    const next = gameReducer(state, trade('SELL', missing.symbol, missing.atomicNumber, 1, 1));
    expect(next.cargo).toEqual({ [missing.symbol]: 3 });
    expect(next.credits).toBe(BUY_CREDITS);
  });

  it('refuses a trade at a system without a Spaceport', () => {
    const { universeNodes } = universeOf();
    const nonPort = Object.values(universeNodes).find((node) => !node.hasSpaceport);
    if (!nonPort) throw new Error('expected a system without a Spaceport');
    const state = dockedAt(nonPort.id);
    const [quote] = ELEMENTS;
    const next = gameReducer(
      state,
      trade('BUY', quote.symbol, quote.atomicNumber, 1, quote.baselineValue)
    );
    expect(next.cargo).toEqual({});
  });

  it('refuses an element at one port that another port lists, and trades it where it is listed', () => {
    const { symbol, atomicNumber, port, other } = listedHere();
    const elsewhere = dockedAt(other);
    const refused = gameReducer(elsewhere, trade('BUY', symbol, atomicNumber, 1, 1));
    expect(refused.cargo).toEqual({});

    const listing = marketAt(elsewhere.portMarkets, port).prices[symbol];
    const accepted = gameReducer(
      dockedAt(port),
      trade('BUY', symbol, atomicNumber, 1, listing.ask)
    );
    expect(accepted.cargo[symbol]).toBe(1);
  });
});
