/**
 * (A) Global invariants after random action sequences.
 *
 * After every step of a bounded random sequence: credits is a non-negative
 * integer, currentEnergy stays within [0, maxEnergy], the active contract slot
 * cap is respected, cargo holds only positive integer quantities, and
 * revealedNodeIds / discoveredElementIds only ever grow (each state is a
 * superset of the previous one).
 *
 * Pure engine only: no React / DOM, no `Date.now()` / `Math.random()`.
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { createInitialGameState, type GameAction, type GameState } from './gameStateMachine';
import { gameReducer } from '@/game/gameReducer';
import { MAX_ACTIVE_CONTRACTS } from './constants';
import { deepFreeze } from '@/test/deepFreeze';
import { ELEMENTS } from '@/lib/elements';
import { CONTRACT_CATALOG, PORT_MARKET } from '@/test/gameFixtures';

const NUM_RUNS = 200;
const FUZZ_SEED = Number(process.env.FUZZ_SEED ?? 20261209);
const fcOptions = { numRuns: NUM_RUNS, seed: FUZZ_SEED } as const;

const symbolArb = fc.constantFrom(...ELEMENTS.map((element) => element.symbol));

interface QuotedElement {
  readonly symbol: string;
  readonly ask: number;
  readonly bid: number;
  readonly atomicNumber: number;
}

const QUOTED_ELEMENTS: readonly QuotedElement[] = Object.entries(PORT_MARKET.prices).map(
  ([symbol, quote]) => ({
    symbol,
    atomicNumber: quote.atomicNumber,
    ask: quote.ask,
    bid: quote.bid,
  })
);

const plainAction = fc.constantFrom<GameAction>(
  { type: 'TOGGLE_SYSTEM_MENU' },
  { type: 'TOGGLE_DEBUG_CONSOLE' },
  { type: 'CLEAR_ROUTE' },
  { type: 'CANCEL_HOP' },
  { type: 'ENTER_MARKET' },
  { type: 'LEAVE_MARKET' },
  { type: 'UNDOCK_TO_ORBIT' },
  { type: 'ENTER_JOB_BOARD' },
  { type: 'LEAVE_JOB_BOARD' },
  { type: 'SCAN_CURRENT_SYSTEM' },
  { type: 'DISMISS_PROBE_NOTICE' },
  { type: 'ACK_DISCOVERY' },
  { type: 'PIRATE_BREACH' },
  { type: 'TRIGGER_PIRATE_AMBUSH' },
  { type: 'TAKE_OFF' },
  { type: 'BACK_TO_SYSTEM' },
  { type: 'CONTINUE_ENDLESS_MODE' }
);

const tickArb = fc.record({
  type: fc.constant('TICK'),
  payload: fc
    .record({
      deltaSeconds: fc.integer({ min: 0, max: 3600 }),
      destinationHasSpaceport: fc.boolean(),
    })
    .map((p) => ({ ...p, deltaMs: p.deltaSeconds * 1000 })),
});

const skipArb = fc.record({
  type: fc.constant('TIME_SKIP_CLICK'),
  payload: fc.record({
    comboTier: fc.integer({ min: 0, max: 20 }),
    destinationHasSpaceport: fc.boolean(),
  }),
});

const executeTradeArb = fc
  .record({
    direction: fc.constantFrom('BUY' as const, 'SELL' as const),
    entry: fc.constantFrom(...QUOTED_ELEMENTS),
    quantity: fc.integer({ min: 1, max: 20 }),
  })
  .map((trade): GameAction => ({
    type: 'EXECUTE_TRADE',
    payload: {
      direction: trade.direction,
      symbol: trade.entry.symbol,
      quantity: trade.quantity,
      price: trade.direction === 'BUY' ? trade.entry.ask : trade.entry.bid,
      atomicNumber: trade.entry.atomicNumber,
    },
  }));

const selectBodyArb = fc.record({
  type: fc.constant('SELECT_BODY'),
  payload: fc.record({ bodyId: fc.string({ minLength: 1, maxLength: 10 }) }),
});

const advanceMiningArb = fc.record({
  type: fc.constant('ADVANCE_MINING'),
  payload: fc.record({
    elementSymbol: symbolArb,
    units: fc.integer({ min: 1, max: 20 }),
    atomicNumber: fc.integer({ min: 1, max: 118 }),
  }),
});

const plotRouteArb = fc.record({
  type: fc.constant('PLOT_ROUTE_NODE'),
  payload: fc.record({ nodeId: fc.string({ minLength: 1, maxLength: 10 }) }),
});

const acceptContractArb = fc.record({
  type: fc.constant('ACCEPT_CONTRACT'),
  payload: fc.record({
    contract: fc.constantFrom(...CONTRACT_CATALOG),
  }),
});

const completeContractArb = fc.record({
  type: fc.constant('COMPLETE_CONTRACT'),
  payload: fc.record({
    contractId: fc.string({ minLength: 1, maxLength: 20 }),
  }),
});

const actionArb = fc.oneof(
  plainAction,
  tickArb,
  skipArb,
  executeTradeArb,
  selectBodyArb,
  advanceMiningArb,
  plotRouteArb,
  acceptContractArb,
  completeContractArb
) as fc.Arbitrary<GameAction>;

function isSubsetOf<T>(sub: readonly T[], sup: readonly T[]): boolean {
  return sub.every((id) => sup.includes(id));
}

function assertGlobalInvariants(state: GameState): void {
  expect(Number.isInteger(state.credits), 'credits is an integer').toBe(true);
  expect(state.credits, 'credits >= 0').toBeGreaterThanOrEqual(0);
  expect(state.currentEnergy, 'energy >= 0').toBeGreaterThanOrEqual(0);
  expect(state.currentEnergy, 'energy <= maxEnergy').toBeLessThanOrEqual(state.maxEnergy);
  expect(state.activeContracts.length, 'slot cap').toBeLessThanOrEqual(MAX_ACTIVE_CONTRACTS);
  for (const [symbol, qty] of Object.entries(state.cargo)) {
    expect(Number.isInteger(qty), `cargo ${symbol} is an integer`).toBe(true);
    expect(qty, `cargo ${symbol} > 0`).toBeGreaterThan(0);
  }
}

describe('global invariants', { timeout: 120_000 }, () => {
  it('holds after every step of a bounded random action sequence', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 20 }),
        fc.array(actionArb, { maxLength: 30 }),
        (seed, actions) => {
          let prior = createInitialGameState(seed);
          for (const action of actions) {
            const next = gameReducer(deepFreeze(prior), action);
            assertGlobalInvariants(next);
            expect(
              isSubsetOf(prior.revealedNodeIds, next.revealedNodeIds),
              'revealed only grows'
            ).toBe(true);
            expect(
              isSubsetOf(prior.discoveredElementIds, next.discoveredElementIds),
              'discovered only grows'
            ).toBe(true);
            prior = next;
          }
        }
      ),
      fcOptions
    );
  });
});
