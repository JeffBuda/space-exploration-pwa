import { describe, expect, it } from 'vitest';
import { createInitialGameState } from './gameStateMachine';
import { gameReducer } from '@/game/gameReducer';
import type { GameAction, GameState } from './gameStateMachine.types';
import { TOTAL_CODEX_ELEMENTS } from './constants';
import { portQuote } from '@/test/portQuote';

const base = (overrides: Partial<GameState> = {}): GameState =>
  Object.freeze({ ...createInitialGameState('discovery-seed'), ...overrides });

const mine = (atomicNumber: number, elementSymbol: string): GameAction => ({
  type: 'ADVANCE_MINING',
  payload: { elementSymbol, units: 1, atomicNumber },
});

const buy = (atomicNumber: number, symbol: string, price: number): GameAction => ({
  type: 'EXECUTE_TRADE',
  payload: { direction: 'BUY', symbol, quantity: 1, price, atomicNumber },
});

describe('lastDiscovery', () => {
  it('starts null on a new game', () => {
    expect(createInitialGameState('s').lastDiscovery).toBeNull();
  });

  it('is set on the first mining discovery of an element', () => {
    const next = gameReducer(base({ gamePhase: 'LANDED_MINING' }), mine(26, 'Fe'));
    expect(next.lastDiscovery).toEqual({
      symbol: 'Fe',
      atomicNumber: 26,
      source: 'MINING',
    });
  });

  it('is not set again for a repeat element', () => {
    const state = base({
      gamePhase: 'LANDED_MINING',
      discoveredElementIds: [26],
      lastDiscovery: null,
    });
    expect(gameReducer(state, mine(26, 'Fe')).lastDiscovery).toBeNull();
  });

  it('is set by a market buy of a new element, but not by a sell', () => {
    const market = base({ gamePhase: 'SPACEPORT_MARKET', credits: 1_000_000, cargo: { Au: 2 } });
    expect(
      gameReducer(market, buy(79, 'Au', portQuote(market, 'Au', 'BUY'))).lastDiscovery
    ).toMatchObject({
      symbol: 'Au',
      source: 'MARKET',
    });
    const sell: GameAction = {
      type: 'EXECUTE_TRADE',
      payload: {
        direction: 'SELL',
        symbol: 'Au',
        quantity: 1,
        price: portQuote(market, 'Au', 'SELL'),
        atomicNumber: 79,
      },
    };
    expect(gameReducer(market, sell).lastDiscovery).toBeNull();
  });

  it('is overwritten by a later discovery when never acknowledged', () => {
    const first = gameReducer(base({ gamePhase: 'LANDED_MINING' }), mine(26, 'Fe'));
    const second = gameReducer(first, mine(29, 'Cu'));
    expect(second.lastDiscovery?.symbol).toBe('Cu');
    expect(second.discoveredElementIds).toEqual([26, 29]);
  });

  it('does not block other actions while pending', () => {
    const pending = gameReducer(base({ gamePhase: 'LANDED_MINING' }), mine(26, 'Fe'));
    expect(gameReducer(pending, { type: 'TAKE_OFF' }).gamePhase).toBe('ORBITING_BODY');
  });

  it('ACK_DISCOVERY clears it and leaves the Codex alone', () => {
    const pending = gameReducer(base({ gamePhase: 'LANDED_MINING' }), mine(26, 'Fe'));
    const acked = gameReducer(pending, { type: 'ACK_DISCOVERY' });
    expect(acked.lastDiscovery).toBeNull();
    expect(acked.discoveredElementIds).toEqual([26]);
    expect(gameReducer(acked, { type: 'ACK_DISCOVERY' })).toBe(acked);
  });

  it('the 118th element goes straight to victory with no reveal', () => {
    const almost = base({
      gamePhase: 'LANDED_MINING',
      discoveredElementIds: Array.from({ length: TOTAL_CODEX_ELEMENTS - 1 }, (_, i) => i + 1),
    });
    const won = gameReducer(almost, mine(118, 'Og'));
    expect(won.gamePhase).toBe('CODEX_VICTORY');
    expect(won.lastDiscovery).toBeNull();
  });

  it('is cleared by RESET_NEW_RUN', () => {
    const pending = gameReducer(base({ gamePhase: 'LANDED_MINING' }), mine(26, 'Fe'));
    expect(gameReducer(pending, { type: 'RESET_NEW_RUN' }).lastDiscovery).toBeNull();
  });
});
