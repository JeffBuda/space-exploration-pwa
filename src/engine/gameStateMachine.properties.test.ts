/**
 * Property-based tests (fast-check) for core deterministic engine logic.
 *
 * Generators are bounded and runs are seeded via `FUZZ_SEED` (default
 * `20261209`), so a failing run prints a reproducible counterexample seed and
 * the shrunk input.
 *
 * Properties:
 *   1. Deterministic replay: the same seed and action sequence give an equal
 *      final state when reduced twice in one process (reducer purity).
 *   2. Pirate toll exactness: `ACKNOWLEDGE_PIRATE_LOSS` removes exactly `computePirateToll(pre.cargo)`; an empty hold takes the
 *      energy penalty and keeps its cargo.
 *   3. Trade bookkeeping: `EXECUTE_TRADE` at the port quote applies exact credit
 *      and cargo deltas; insufficient funds or cargo leave state unchanged; any
 *      price other than the quote is rejected.
 *   4. Contract bookkeeping: acceptance deducts the deposit and respects the
 *      `MAX_ACTIVE_CONTRACTS` cap; completion pays `bid + deposit` and removes
 *      the contract.
 *   5. Offline elapsed formula: `elapsedMs = max(0, nowMs - lastSavedMs)` when
 *      `lastSavedMs > 0`, else `0`.
 *   6. Mining exactness: crediting mined units adds exactly `units` to the hold;
 *      non-positive units are rejected.
 *
 * Pure engine only: no React / DOM, no `Date.now()` / `Math.random()`.
 */

import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  createInitialGameState,
  type ActiveContract,
  type GameAction,
  type GameState,
} from './gameStateMachine';
import { quickFleetReducer } from '@/test/quickFleetReducer';
import { computePirateToll } from './pirates';
import { mineUnits } from '@/test/mineUnits';
import {
  HOURLY_MAINTENANCE_COST_CR,
  MAINTENANCE_INTERVAL_SECONDS,
  MAX_ACTIVE_CONTRACTS,
  PIRATE_EMPTY_HOLD_ENERGY_PENALTY,
} from './constants';
import { getDeliveryBlocker } from './gameStateMachine.contracts';
import { resolveOfflineProgression } from './offlineProgression';
import { generatePortContractCatalog, getAvailableContractsForPort } from './contractEngine';
import { ELEMENTS } from '@/lib/elements';
import { getElementBySymbol } from '@/lib/game';
import { marketAt } from './portMarkets';
import { deepFreeze } from '@/test/deepFreeze';
import { fuzzRuns, fuzzSeed, fuzzTimeout } from '@/test/fuzzBudget';

// ── Tunables ────────────────────────────────────────────────────────────────

const SEED = 'properties-seed-2026';
const NUM_RUNS = fuzzRuns(200);
const FUZZ_SEED = fuzzSeed(20261209);
const fcOptions = { numRuns: NUM_RUNS, seed: FUZZ_SEED } as const;
const PORT_ID = 'sol';

// ── Shared fixtures ─────────────────────────────────────────────────────────

const base = createInitialGameState(SEED);

function hub(): GameState {
  return quickFleetReducer(base, {
    type: 'COMPLETE_INSTALL',
    payload: { isStandalone: true, existingRun: false },
  });
}

/**
 * Job Board with the whole seeded universe revealed, scanned and charted.
 * Only then does the fog-of-war filter expose port contracts (a fresh game has none).
 */
function knownUniverseJobBoard(): GameState {
  const jobHub = quickFleetReducer(hub(), { type: 'ENTER_JOB_BOARD' });
  const nodeIds = Object.keys(jobHub.universeNodes);
  return {
    ...jobHub,
    revealedNodeIds: nodeIds,
    scannedSystemIds: nodeIds,
    probeChartedEdgeIds: jobHub.universeEdges.map((edge) => edge.id),
  };
}

const jobBoard = knownUniverseJobBoard();
const CONTRACT_CATALOG = getAvailableContractsForPort(jobBoard, PORT_ID);

function pirateLossState(overrides: Partial<GameState> = {}): GameState {
  return { ...createInitialGameState(SEED), gamePhase: 'PIRATE_LOSS', ...overrides };
}

function marketState(overrides: Partial<GameState> = {}): GameState {
  return {
    ...createInitialGameState(SEED),
    gamePhase: 'SPACEPORT_MARKET',
    cargo: {},
    ...overrides,
  };
}

function miningState(overrides: Partial<GameState> = {}): GameState {
  return { ...createInitialGameState(SEED), gamePhase: 'LANDED_MINING', ...overrides };
}

function starSystemHubState(overrides: Partial<GameState> = {}): GameState {
  return { ...createInitialGameState(SEED), gamePhase: 'STAR_SYSTEM_HUB', ...overrides };
}

// ── Generators (bounded) ────────────────────────────────────────────────────

const symbolArb = fc.constantFrom(...ELEMENTS.map((e) => e.symbol));

const cargoArb = fc
  .array(fc.tuple(symbolArb, fc.integer({ min: 1, max: 20 })), { maxLength: 6 })
  .map((entries) => {
    const cargo: Record<string, number> = {};
    for (const [symbol, qty] of entries) cargo[symbol] = (cargo[symbol] ?? 0) + qty;
    return cargo;
  });

interface QuotedElement {
  readonly symbol: string;
  readonly atomicNumber: number;
  readonly ask: number;
  readonly bid: number;
}

/** Elements the port actually quotes, with the prices the engine will accept. */
const QUOTED_ELEMENTS: readonly QuotedElement[] = Object.entries(
  marketAt(createInitialGameState(SEED).portMarkets, PORT_ID).prices
).map(([symbol, quote]) => ({
  symbol,
  atomicNumber: quote.atomicNumber,
  ask: quote.ask,
  bid: quote.bid,
}));

const tradeArb = fc.record({
  direction: fc.constantFrom('BUY' as const, 'SELL' as const),
  entry: fc.constantFrom(...QUOTED_ELEMENTS),
  quantity: fc.integer({ min: 1, max: 100 }),
  credits: fc.integer({ min: 0, max: 100_000 }),
  held: fc.integer({ min: 0, max: 50 }),
});

const quotePrice = (trade: { direction: 'BUY' | 'SELL'; entry: QuotedElement }): number =>
  trade.direction === 'BUY' ? trade.entry.ask : trade.entry.bid;

const timestampArb = fc.record({
  nowMs: fc.integer({ min: 0, max: 30 * 86_400_000 }),
  lastSavedMs: fc.integer({ min: -1_000, max: 30 * 86_400_000 }),
});

// ── Property 1: deterministic replay ────────────────────────────────────────

const plainAction = fc.constantFrom<GameAction>(
  { type: 'TOGGLE_SYSTEM_MENU' },
  { type: 'TOGGLE_DEBUG_CONSOLE' },
  { type: 'CLEAR_ROUTE' },
  { type: 'TRIGGER_PIRATE_AMBUSH' },
  { type: 'PIRATE_BREACH' },
  { type: 'ENTER_MARKET' },
  { type: 'LEAVE_MARKET' },
  { type: 'UNDOCK_TO_ORBIT' },
  { type: 'ENTER_JOB_BOARD' },
  { type: 'LEAVE_JOB_BOARD' },
  { type: 'APPROACH_LANDING' },
  { type: 'BACK_TO_SYSTEM' },
  { type: 'ABORT_LANDING' },
  { type: 'TAKE_OFF' },
  { type: 'CONTINUE_ENDLESS_MODE' },
  { type: 'RESET_NEW_RUN' },
  { type: 'SCAN_CURRENT_SYSTEM' },
  { type: 'DISMISS_PROBE_NOTICE' }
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

const selectBodyArb = fc.record({
  type: fc.constant('SELECT_BODY'),
  payload: fc.record({ bodyId: fc.string({ minLength: 1, maxLength: 10 }) }),
});

const executeTradeArb = tradeArb.map((trade): GameAction => ({
  type: 'EXECUTE_TRADE',
  payload: {
    direction: trade.direction,
    symbol: trade.entry.symbol,
    quantity: trade.quantity,
    price: quotePrice(trade),
    atomicNumber: trade.entry.atomicNumber,
  },
}));

const actionArb = fc.oneof(
  plainAction,
  tickArb,
  skipArb,
  executeTradeArb,
  selectBodyArb
) as fc.Arbitrary<GameAction>;

function reduceAll(seed: string, actions: readonly GameAction[]): GameState {
  return actions.reduce<GameState>(
    (state, action) => quickFleetReducer(state, action),
    createInitialGameState(seed)
  );
}

describe('deterministic replay', { timeout: fuzzTimeout(120_000) }, () => {
  it('same seed + same bounded action sequence => identical final state', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 20 }),
        fc.array(actionArb, { maxLength: 60 }),
        (seed, actions) => {
          expect(reduceAll(seed, actions)).toEqual(reduceAll(seed, actions));
        }
      ),
      fcOptions
    );
  });
});

// ── Property 2: pirate toll exactness ───────────────────────────────────────

describe('pirate toll exactness', { timeout: fuzzTimeout(120_000) }, () => {
  it('ACKNOWLEDGE_PIRATE_LOSS applies exactly computePirateToll(pre.cargo); empty hold => energy penalty', () => {
    fc.assert(
      fc.property(cargoArb, fc.integer({ min: 0, max: 100 }), (cargo, energy) => {
        const pre = deepFreeze(pirateLossState({ cargo, currentEnergy: energy }));
        const toll = computePirateToll(pre.cargo);
        const next = quickFleetReducer(pre, {
          type: 'ACKNOWLEDGE_PIRATE_LOSS',
          payload: {},
        });
        const totalUnits = Object.values(pre.cargo).reduce((sum, qty) => sum + qty, 0);
        if (totalUnits === 0) {
          expect(next.cargo).toEqual(pre.cargo);
          expect(next.currentEnergy).toBe(
            Math.max(0, pre.currentEnergy - PIRATE_EMPTY_HOLD_ENERGY_PENALTY)
          );
        } else {
          const expected: Record<string, number> = {};
          for (const [symbol, qty] of Object.entries(pre.cargo)) {
            const remaining = Math.max(0, qty - (toll[symbol] ?? 0));
            if (remaining > 0) expected[symbol] = remaining;
          }
          expect(next.cargo).toEqual(expected);
        }
        expect(next.currentEnergy).toBeGreaterThanOrEqual(0);
      }),
      fcOptions
    );
  });
});

// ── Property 3: trade bookkeeping ───────────────────────────────────────────

describe('trade bookkeeping', { timeout: fuzzTimeout(120_000) }, () => {
  it('a trade at the port quote applies exact credit/cargo deltas; insufficient funds/cargo leaves state unchanged', () => {
    fc.assert(
      fc.property(tradeArb, (trade) => {
        const { direction, entry, quantity, credits, held } = trade;
        const { symbol, atomicNumber } = entry;
        const price = quotePrice(trade);
        const total = Math.floor(price * quantity);
        const pre = deepFreeze(marketState({ credits, cargo: held > 0 ? { [symbol]: held } : {} }));
        const next = quickFleetReducer(pre, {
          type: 'EXECUTE_TRADE',
          payload: { direction, symbol, quantity, price, atomicNumber },
        });
        if (direction === 'BUY') {
          if (pre.credits < total) {
            expect(next).toEqual(pre);
          } else {
            expect(next.credits).toBe(pre.credits - total);
            expect(next.cargo[symbol]).toBe((pre.cargo[symbol] ?? 0) + quantity);
          }
        } else {
          const heldQty = pre.cargo[symbol] ?? 0;
          if (heldQty < quantity) {
            expect(next).toEqual(pre);
          } else {
            expect(next.credits).toBe(pre.credits + total);
            const remaining = heldQty - quantity;
            if (remaining === 0) expect(symbol in next.cargo).toBe(false);
            else expect(next.cargo[symbol]).toBe(remaining);
          }
        }
        expect(Number.isInteger(next.credits)).toBe(true);
        expect(next.credits).toBeGreaterThanOrEqual(0);
      }),
      fcOptions
    );
  });

  it('a price other than the port quote is rejected and leaves state unchanged', () => {
    fc.assert(
      fc.property(tradeArb, fc.integer({ min: 1, max: 1000 }), (trade, offset) => {
        const { direction, entry, quantity, credits, held } = trade;
        const badPrice = quotePrice(trade) + offset;
        const pre = deepFreeze(
          marketState({ credits, cargo: held > 0 ? { [entry.symbol]: held } : {} })
        );
        const next = quickFleetReducer(pre, {
          type: 'EXECUTE_TRADE',
          payload: {
            direction,
            symbol: entry.symbol,
            quantity,
            price: badPrice,
            atomicNumber: entry.atomicNumber,
          },
        });
        expect(next).toEqual(pre);
      }),
      fcOptions
    );
  });
});

// ── Property 4: contract bookkeeping ────────────────────────────────────────

describe('contract bookkeeping', { timeout: fuzzTimeout(120_000) }, () => {
  it('the job board fixture exposes port contracts', () => {
    expect(CONTRACT_CATALOG.length).toBeGreaterThan(0);
    expect(generatePortContractCatalog(jobBoard, PORT_ID).length).toBeGreaterThan(0);
  });

  it('acceptance deducts the deposit when under the slot cap and has the funds', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...CONTRACT_CATALOG),
        fc.integer({ min: 0, max: 100_000 }),
        (listing, credits) => {
          const pre = deepFreeze({ ...jobBoard, credits, activeContracts: [] });
          const next = quickFleetReducer(pre, {
            type: 'ACCEPT_CONTRACT',
            payload: { contract: listing },
          });
          const deposit = listing.depositCredits;
          if (pre.activeContracts.length >= MAX_ACTIVE_CONTRACTS || pre.credits < deposit) {
            expect(next).toEqual(pre);
          } else {
            expect(next.activeContracts).toHaveLength(1);
            expect(next.activeContracts[0]?.id).toBe(listing.id);
            expect(next.credits).toBe(pre.credits - deposit);
          }
          expect(next.activeContracts.length).toBeLessThanOrEqual(MAX_ACTIVE_CONTRACTS);
        }
      ),
      fcOptions
    );
  });

  it('rejects acceptance once the MAX_ACTIVE_CONTRACTS slot cap is reached', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...CONTRACT_CATALOG),
        fc.integer({ min: 0, max: 100_000 }),
        (listing, credits) => {
          const full: ActiveContract[] = Array.from({ length: MAX_ACTIVE_CONTRACTS }, () => ({
            ...CONTRACT_CATALOG[0],
            acceptedAtElapsedSeconds: 0,
            remainingSeconds: CONTRACT_CATALOG[0].timeLimitSeconds,
          }));
          const pre = deepFreeze({ ...jobBoard, credits, activeContracts: full });
          const next = quickFleetReducer(pre, {
            type: 'ACCEPT_CONTRACT',
            payload: { contract: listing },
          });
          expect(next).toEqual(pre);
          expect(next.activeContracts).toHaveLength(MAX_ACTIVE_CONTRACTS);
        }
      ),
      fcOptions
    );
  });

  it('completion pays bid + deposit, removes the contract, and deducts element_supply cargo', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...CONTRACT_CATALOG),
        fc.integer({ min: 0, max: 100_000 }),
        fc.integer({ min: 0, max: 100 }),
        (listing, credits, held) => {
          const contract: ActiveContract = {
            ...listing,
            acceptedAtElapsedSeconds: 0,
            remainingSeconds: listing.timeLimitSeconds,
          };
          const cargo: Record<string, number> = {};
          if (listing.kind === 'element_supply' && listing.elementSymbol) {
            cargo[listing.elementSymbol] = held;
          }
          const pre = deepFreeze(
            starSystemHubState({
              currentLocationId: listing.destinationSystemId,
              credits,
              cargo,
              activeContracts: [contract],
            })
          );
          const next = quickFleetReducer(pre, {
            type: 'COMPLETE_CONTRACT',
            payload: { contractId: contract.id },
          });
          if (getDeliveryBlocker(pre, contract) !== null) {
            expect(next).toEqual(pre);
          } else {
            expect(next.activeContracts).toHaveLength(0);
            expect(next.credits).toBe(pre.credits + contract.bidCredits + contract.depositCredits);
            if (listing.kind === 'element_supply' && listing.elementSymbol) {
              const remaining = Math.max(
                0,
                (pre.cargo[listing.elementSymbol] ?? 0) - (listing.elementQuantity ?? 0)
              );
              if (remaining === 0) expect(listing.elementSymbol in next.cargo).toBe(false);
              else expect(next.cargo[listing.elementSymbol]).toBe(remaining);
            }
          }
        }
      ),
      fcOptions
    );
  });
});

// ── Property 5: offline elapsed formula ─────────────────────────────────────

describe('offline elapsed formula', { timeout: fuzzTimeout(120_000) }, () => {
  it('elapsedMs = max(0, nowMs - lastSavedMs) when lastSavedMs > 0 else 0', () => {
    fc.assert(
      fc.property(timestampArb, ({ nowMs, lastSavedMs }) => {
        const pre = deepFreeze(createInitialGameState(SEED));
        const resolved = resolveOfflineProgression(pre, nowMs, lastSavedMs);
        const expectedMs = lastSavedMs > 0 ? Math.max(0, nowMs - lastSavedMs) : 0;
        expect(resolved.elapsedMs).toBe(expectedMs);
        expect(resolved.elapsedSeconds).toBe(expectedMs / 1000);
        const dueHours = Math.floor(expectedMs / 1000 / MAINTENANCE_INTERVAL_SECONDS);
        // Billing stops at the bill that breaches the bankruptcy limit; the run is over.
        const billsToBankruptcy =
          Math.floor((pre.credits - pre.bankruptcyCreditLimit) / HOURLY_MAINTENANCE_COST_CR) + 1;
        const hoursBilled =
          pre.credits - dueHours * HOURLY_MAINTENANCE_COST_CR < pre.bankruptcyCreditLimit
            ? Math.min(dueHours, billsToBankruptcy)
            : dueHours;
        expect(resolved.state.credits).toBe(pre.credits - hoursBilled * HOURLY_MAINTENANCE_COST_CR);
        expect(resolved.state.currentEnergy).toBeGreaterThanOrEqual(0);
        expect(resolved.state.currentEnergy).toBeLessThanOrEqual(resolved.state.maxEnergy);
      }),
      fcOptions
    );
  });
});

// ── Property 6: mining exactness ────────────────────────────────────────────

describe('mining exactness', { timeout: fuzzTimeout(120_000) }, () => {
  it('mined units add exactly `units` and discovers the element; non-positive units rejected', () => {
    fc.assert(
      fc.property(
        symbolArb,
        fc.integer({ min: 1, max: 20 }),
        fc.integer({ min: -5, max: 0 }),
        (symbol, units, badUnits) => {
          const atomicNumber = getElementBySymbol(symbol)?.atomicNumber ?? 1;
          const pre = deepFreeze(miningState({ miningElement: symbol, cargo: {} }));
          const next = mineUnits(pre, symbol, units, atomicNumber);
          expect(next.cargo[symbol]).toBe(units);
          expect(next.discoveredElementIds).toContain(atomicNumber);
          const rejected = mineUnits(pre, symbol, badUnits, atomicNumber);
          expect(rejected).toBe(pre);
        }
      ),
      fcOptions
    );
  });
});
