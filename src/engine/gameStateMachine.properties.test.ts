/**
 * Property-based tests (fast-check) for core deterministic engine logic.
 *
 * Every property pins down a real, source-supported invariant or documented
 * contract. Generators are bounded and runs are seeded via `FUZZ_SEED`
 * (default `20261209`) so CI is stable and a failing seed is reproducible:
 * fast-check prints the counterexample seed and the shrunk input on failure.
 *
 * Properties:
 *   1. Deterministic replay — same seed + same action sequence => identical
 *      final state (`createInitialGameState` + `gameReducer` purity).
 *   2. Pirate toll exactness — `ACKNOWLEDGE_PIRATE_LOSS` without `stolenCargo`
 *      removes exactly `computePirateToll(pre.cargo)`; empty hold => energy
 *      penalty, cargo unchanged
 *      (`pirates.ts` `computePirateToll`,
 *      `gameStateMachine.transit.ts` `handleAcknowledgePirateLoss`).
 *   3. Trade bookkeeping — `BUY`/`SELL` apply exact credit/cargo deltas;
 *      rejected trades (insufficient funds / cargo) leave state deeply unchanged
 *      (`gameStateMachine.transitions.ts` `handleExecuteTrade`).
 *   4. Contract bookkeeping — acceptance deducts the deposit and respects the
 *      `MAX_ACTIVE_CONTRACTS` slot cap; completion pays `bid + deposit` and
 *      removes the contract (`gameStateMachine.contracts.ts`).
 *   5. Offline elapsed formula — `elapsedMs = max(0, nowMs - lastSavedMs)` when
 *      `lastSavedMs > 0` else `0`; `elapsedSeconds = elapsedMs / 1000`
 *      (`offlineProgression.ts` `resolveOfflineProgression`).
 *   6. Mining exactness — `ADVANCE_MINING` adds exactly `units` to the hold and
 *      logs the element; non-positive units are rejected
 *      (`gameStateMachine.orbits.ts` `handleAdvanceMining`).
 *
 * Pure engine only: no React / DOM, no `Date.now()` / `Math.random()`.
 */

import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  createInitialGameState,
  gameReducer,
  type ActiveContract,
  type GameAction,
  type GameState,
} from './gameStateMachine';
import { computePirateToll } from './pirates';
import { MAX_ACTIVE_CONTRACTS, PIRATE_EMPTY_HOLD_ENERGY_PENALTY } from './constants';
import { getDeliveryBlocker } from './gameStateMachine.contracts';
import { resolveOfflineProgression } from './offlineProgression';
import { getAvailableContractsForPort } from './contractEngine';
import { ELEMENTS } from '@/lib/elements';
import { getElementBySymbol } from '@/lib/game';
import { deepFreeze } from '@/test/deepFreeze';

// ── Tunables ────────────────────────────────────────────────────────────────

const SEED = 'properties-seed-2026';
const NUM_RUNS = 200;
const FUZZ_SEED = Number(process.env.FUZZ_SEED ?? 20261209);
/** Reproducible fast-check settings; a failure prints the counterexample seed. */
const fcOptions = { numRuns: NUM_RUNS, seed: FUZZ_SEED } as const;

// ── Shared fixtures ─────────────────────────────────────────────────────────

const base = createInitialGameState(SEED);

function hub(): GameState {
  return gameReducer(base, {
    type: 'COMPLETE_INSTALL',
    payload: { isStandalone: true, existingRun: false },
  });
}

/** Hub at Sol, then the Job Board: real fog-of-war-filtered listings follow. */
const jobHub = gameReducer(hub(), { type: 'ENTER_JOB_BOARD' });
/** Real listings at Sol; non-empty per the seeded universe (see invariants test). */
const CONTRACT_CATALOG = getAvailableContractsForPort(jobHub, 'sol');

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

/** Real Periodic Table symbols paired with their atomic numbers. */
const TRADE_ENTRIES = ELEMENTS.map((e) => ({ symbol: e.symbol, atomicNumber: e.atomicNumber }));
const symbolArb = fc.constantFrom(...ELEMENTS.map((e) => e.symbol));

const cargoArb = fc
  .array(fc.tuple(symbolArb, fc.integer({ min: 1, max: 20 })), { maxLength: 6 })
  .map((entries) => {
    const cargo: Record<string, number> = {};
    for (const [symbol, qty] of entries) cargo[symbol] = (cargo[symbol] ?? 0) + qty;
    return cargo;
  });

const tradeArb = fc.record({
  direction: fc.constantFrom('BUY', 'SELL'),
  entry: fc.constantFrom(...TRADE_ENTRIES),
  quantity: fc.integer({ min: 1, max: 100 }),
  price: fc.integer({ min: 0, max: 1000 }),
  credits: fc.integer({ min: 0, max: 100_000 }),
  held: fc.integer({ min: 0, max: 50 }),
});

const timestampArb = fc.record({
  nowMs: fc.integer({ min: 0, max: 30 * 86_400_000 }),
  lastSavedMs: fc.integer({ min: -1_000, max: 30 * 86_400_000 }),
});

// ── Property 1: deterministic replay ────────────────────────────────────────

const plainAction = fc.constantFrom(
  { type: 'TOGGLE_SYSTEM_MENU' },
  { type: 'TOGGLE_DEBUG_CONSOLE' },
  { type: 'CLEAR_ROUTE' },
  { type: 'CANCEL_HOP' },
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
  { type: 'ACCEPT_TOW_RECOVERY' },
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

const tradeArb1 = fc.record({
  type: fc.constant('EXECUTE_TRADE'),
  payload: fc
    .record({
      direction: fc.constantFrom('BUY', 'SELL'),
      entry: fc.constantFrom(...TRADE_ENTRIES),
      quantity: fc.integer({ min: 1, max: 100 }),
      price: fc.integer({ min: 0, max: 1000 }),
    })
    .map(({ direction, entry, quantity, price }) => ({
      direction,
      symbol: entry.symbol,
      quantity,
      price,
      atomicNumber: entry.atomicNumber,
    })),
});

const selectBodyArb = fc.record({
  type: fc.constant('SELECT_BODY'),
  payload: fc.record({ bodyId: fc.string({ minLength: 1, maxLength: 10 }) }),
});

const actionArb = fc.oneof(
  plainAction,
  tickArb,
  skipArb,
  tradeArb1,
  selectBodyArb
) as fc.Arbitrary<GameAction>;

describe('deterministic replay', { timeout: 120_000 }, () => {
  it('same seed + same bounded action sequence => identical final state', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 20 }),
        fc.array(actionArb, { maxLength: 60 }),
        (seed, actions) => {
          const a = actions.reduce<GameState>(
            (s, act) => gameReducer(s, act),
            createInitialGameState(seed)
          );
          const b = actions.reduce<GameState>(
            (s, act) => gameReducer(s, act),
            createInitialGameState(seed)
          );
          expect(a).toEqual(b);
        }
      ),
      fcOptions
    );
  });
});

// ── Property 2: pirate toll exactness ───────────────────────────────────────

describe('pirate toll exactness', { timeout: 120_000 }, () => {
  it('ACKNOWLEDGE_PIRATE_LOSS applies exactly computePirateToll(pre.cargo); empty hold => energy penalty', () => {
    fc.assert(
      fc.property(cargoArb, fc.integer({ min: 0, max: 100 }), (cargo, energy) => {
        const pre = deepFreeze(pirateLossState({ cargo, currentEnergy: energy }));
        const toll = computePirateToll(pre.cargo);
        const next = gameReducer(pre, {
          type: 'ACKNOWLEDGE_PIRATE_LOSS',
          payload: {},
        });
        const totalUnits = Object.values(pre.cargo).reduce((sum, qty) => sum + qty, 0);
        if (totalUnits === 0) {
          // Empty hold: thruster-damage energy penalty, cargo untouched.
          expect(next.cargo).toEqual(pre.cargo);
          expect(next.currentEnergy).toBe(
            Math.max(0, pre.currentEnergy - PIRATE_EMPTY_HOLD_ENERGY_PENALTY)
          );
        } else {
          // Non-empty hold: exactly the toll is removed from the most valuable stack.
          const expected: Record<string, number> = {};
          for (const [symbol, qty] of Object.entries(pre.cargo)) {
            const rem = Math.max(0, qty - (toll[symbol] ?? 0));
            if (rem > 0) expected[symbol] = rem;
          }
          expect(next.cargo).toEqual(expected);
        }
        // Global invariant: energy never negative.
        expect(next.currentEnergy).toBeGreaterThanOrEqual(0);
      }),
      fcOptions
    );
  });
});

// ── Property 3: trade bookkeeping ───────────────────────────────────────────

describe('trade bookkeeping', { timeout: 120_000 }, () => {
  it('BUY/SELL apply exact credit/cargo deltas; insufficient funds/cargo leaves state unchanged', () => {
    fc.assert(
      fc.property(tradeArb, ({ direction, entry, quantity, price, credits, held }) => {
        const { symbol, atomicNumber } = entry;
        const total = Math.floor(price * quantity);
        const pre = deepFreeze(marketState({ credits, cargo: { [symbol]: held } }));
        const next = gameReducer(pre, {
          type: 'EXECUTE_TRADE',
          payload: { direction, symbol, quantity, price, atomicNumber },
        });
        if (direction === 'BUY') {
          if (pre.credits < total) {
            expect(next).toEqual(pre);
          } else {
            expect(next.credits).toBe(pre.credits - total);
            expect(next.cargo[symbol]).toBe(pre.cargo[symbol] + quantity);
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
});

// ── Property 4: contract bookkeeping ────────────────────────────────────────

describe('contract bookkeeping', { timeout: 120_000 }, () => {
  it('acceptance deducts the deposit when under the slot cap and has the funds', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...CONTRACT_CATALOG),
        fc.integer({ min: 0, max: 100_000 }),
        (listing, credits) => {
          const pre = deepFreeze({ ...jobHub, credits, activeContracts: [] });
          const next = gameReducer(pre, {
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
          const pre = deepFreeze({ ...jobHub, credits, activeContracts: full });
          const next = gameReducer(pre, {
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
          const next = gameReducer(pre, {
            type: 'COMPLETE_CONTRACT',
            payload: { contractId: contract.id },
          });
          if (getDeliveryBlocker(pre, contract) !== null) {
            expect(next).toEqual(pre);
          } else {
            expect(next.activeContracts).toHaveLength(0);
            expect(next.credits).toBe(pre.credits + contract.bidCredits + contract.depositCredits);
            if (listing.kind === 'element_supply' && listing.elementSymbol) {
              const rem = Math.max(
                0,
                (pre.cargo[listing.elementSymbol] ?? 0) - (listing.elementQuantity ?? 0)
              );
              if (rem === 0) expect(listing.elementSymbol in next.cargo).toBe(false);
              else expect(next.cargo[listing.elementSymbol]).toBe(rem);
            }
          }
        }
      ),
      fcOptions
    );
  });
});

// ── Property 5: offline elapsed formula ─────────────────────────────────────

describe('offline elapsed formula', { timeout: 120_000 }, () => {
  it('elapsedMs = max(0, nowMs - lastSavedMs) when lastSavedMs > 0 else 0', () => {
    fc.assert(
      fc.property(timestampArb, ({ nowMs, lastSavedMs }) => {
        const pre = deepFreeze(createInitialGameState(SEED));
        const resolved = resolveOfflineProgression(pre, nowMs, lastSavedMs);
        const expectedMs = lastSavedMs > 0 ? Math.max(0, nowMs - lastSavedMs) : 0;
        expect(resolved.elapsedMs).toBe(expectedMs);
        expect(resolved.elapsedSeconds).toBe(expectedMs / 1000);
        // Credits are never touched by offline progression.
        expect(resolved.state.credits).toBe(pre.credits);
        expect(resolved.state.currentEnergy).toBeGreaterThanOrEqual(0);
        expect(resolved.state.currentEnergy).toBeLessThanOrEqual(resolved.state.maxEnergy);
      }),
      fcOptions
    );
  });
});

// ── Property 6: mining exactness ────────────────────────────────────────────

describe('mining exactness', { timeout: 120_000 }, () => {
  it('ADVANCE_MINING adds exactly `units` and logs the element; non-positive units rejected', () => {
    fc.assert(
      fc.property(
        symbolArb,
        fc.integer({ min: 1, max: 20 }),
        fc.integer({ min: -5, max: 0 }),
        (symbol, units, badUnits) => {
          const element = getElementBySymbol(symbol);
          const atomicNumber = element?.atomicNumber ?? 1;
          const pre = deepFreeze(miningState({ miningElement: symbol, cargo: {} }));
          const next = gameReducer(pre, {
            type: 'ADVANCE_MINING',
            payload: { elementSymbol: symbol, units, atomicNumber },
          });
          expect(next.cargo[symbol]).toBe(units);
          expect(next.discoveredElementIds).toContain(atomicNumber);
          // Non-positive units are rejected with the same state reference.
          const rejected = gameReducer(pre, {
            type: 'ADVANCE_MINING',
            payload: { elementSymbol: symbol, units: badUnits, atomicNumber },
          });
          expect(rejected).toBe(pre);
        }
      ),
      fcOptions
    );
  });
});
