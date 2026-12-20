/**
 * Property-based fuzzing (fast-check) for the contract, loan and finance engines.
 *
 * Pure engine only: no React / DOM, no `Date.now()` / `Math.random()`. Seeded via
 * `FUZZ_SEED` for reproducible counterexamples.
 *
 * Contracts:
 *  - `generatePortContractCatalog`: bids and deposits >= 1, unique ids, valid
 *    distance tier, valid element symbol, deadline bucket consistent with the
 *    window, at most 20 listings
 *  - `getAvailableContractsForPort`: never throws, returns a subset of the catalog
 * Loans:
 *  - `getPortLoanOffers`: principal in range, term in the fixed options, rate in
 *    [0.05, 0.25], `totalOwed = principal + totalInterest`, unique ids, max 3 offers
 *  - `scheduledInstallment` / `remainingOwedCredits` / `getLoanPayoffCredits`:
 *    non-negative, `principal + interest = total`, closes at the term
 *  - `loanInstallmentsDueWithin`, `hourlyDebtServiceCredits`, `computePendingLoanCredits`:
 *    non-negative
 * Finance:
 *  - `deadlineBucketForSeconds`, `getStaticAverageElementPrice`, `cargoValueAtStaticAverages`:
 *    bounded, non-negative, never throw
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { createInitialGameState, type ActiveLoan, type GameState } from './gameStateMachine';
import { gameReducer } from '@/game/gameReducer';
import {
  generatePortContractCatalog,
  getAvailableContractsForPort,
  deadlineBucketForSeconds,
} from './contractEngine';
import {
  getPortLoanOffers,
  scheduledInstallment,
  remainingOwedCredits,
  getLoanPayoffCredits,
  loanInstallmentsDueWithin,
  hourlyDebtServiceCredits,
  computePendingLoanCredits,
  getStaticAverageElementPrice,
  cargoValueAtStaticAverages,
} from './loans';
import { LOAN_OFFERS_PER_PORT } from './constants';
import { ELEMENTS } from '@/lib/elements';
import { deepFreeze } from '@/test/deepFreeze';
import { fuzzRuns, fuzzSeed, fuzzTimeout } from '@/test/fuzzBudget';

const NUM_RUNS = fuzzRuns(200);
const FUZZ_SEED = fuzzSeed(20261209);
const fcOptions = { numRuns: NUM_RUNS, seed: FUZZ_SEED } as const;

const VALID_SYMBOLS = new Set(ELEMENTS.map((element) => element.symbol));
const PORT_ID = 'sol';

function hub(seed: string): GameState {
  return gameReducer(createInitialGameState(seed), {
    type: 'COMPLETE_INSTALL',
    payload: { isStandalone: true, existingRun: false },
  });
}

/** Fully revealed, scanned and charted hub so the job board exposes port contracts. */
function knownUniverseJobBoard(seed: string): GameState {
  const jobHub = hub(seed);
  const nodeIds = Object.keys(jobHub.universeNodes);
  return {
    ...jobHub,
    revealedNodeIds: nodeIds,
    scannedSystemIds: nodeIds,
    probeChartedEdgeIds: jobHub.universeEdges.map((edge) => edge.id),
  };
}

function activeLoan(overrides: Partial<ActiveLoan> = {}): ActiveLoan {
  return {
    id: 'sol-loan-1-0',
    offerId: 'sol-loan-1',
    systemId: 'sol',
    principalCredits: 240,
    interestRate: 0.1,
    termHours: 24,
    totalInterestCredits: 24,
    totalOwedCredits: 264,
    remainingPrincipalCredits: 240,
    interestPaidCredits: 0,
    hoursBilled: 0,
    secondsSinceLastBill: 0,
    accruedSeconds: 0,
    pendingLoanCredits: 0,
    takenAtElapsedSeconds: 0,
    ...overrides,
  };
}

describe('contract catalog fuzz', { timeout: fuzzTimeout(120_000) }, () => {
  it('every listing is well-formed: bid/deposit >= 1, unique id, valid tier and element', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 24 }), (seed) => {
        const state = deepFreeze(knownUniverseJobBoard(seed));
        const catalog = generatePortContractCatalog(state, PORT_ID);
        expect(catalog.length).toBeLessThanOrEqual(20);
        const ids = new Set<string>();
        for (const listing of catalog) {
          expect(
            Number.isInteger(listing.bidCredits) && listing.bidCredits >= 1,
            `bid ${listing.bidCredits}`
          ).toBe(true);
          expect(
            Number.isInteger(listing.depositCredits) && listing.depositCredits >= 1,
            `deposit ${listing.depositCredits}`
          ).toBe(true);
          expect(['local', 'mid_range', 'epic']).toContain(listing.distanceTier);
          expect(['sprint', 'session', 'multi_day', 'untimed']).toContain(listing.deadlineBucket);
          expect(
            listing.timeLimitSeconds === null || Number.isFinite(listing.timeLimitSeconds)
          ).toBe(true);
          expect(ids.has(listing.id), `duplicate contract id ${listing.id}`).toBe(false);
          ids.add(listing.id);
          if (listing.kind === 'element_supply') {
            expect(listing.elementSymbol, `element_supply listing missing symbol`).toBeDefined();
            if (listing.elementSymbol) {
              expect(
                VALID_SYMBOLS.has(listing.elementSymbol),
                `invalid element ${listing.elementSymbol}`
              ).toBe(true);
            }
            expect(
              Number.isInteger(listing.elementQuantity ?? 0) && (listing.elementQuantity ?? 0) >= 1,
              `element quantity ${listing.elementQuantity}`
            ).toBe(true);
          }
          expect(Number.isInteger(listing.hopCount) && listing.hopCount >= 1).toBe(true);
        }
      }),
      fcOptions
    );
  });

  it('getAvailableContractsForPort never throws and returns catalog listings only', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 24 }), (seed) => {
        const state = deepFreeze(knownUniverseJobBoard(seed));
        const available = getAvailableContractsForPort(state, PORT_ID);
        const catalog = generatePortContractCatalog(state, PORT_ID);
        const catalogIds = new Set(catalog.map((listing) => listing.id));
        for (const listing of available) {
          expect(catalogIds.has(listing.id)).toBe(true);
        }
      }),
      fcOptions
    );
  });

  it('deadlineBucketForSeconds maps windows to buckets at the documented boundaries', () => {
    fc.assert(
      fc.property(fc.integer({ min: -1000, max: 30 * 86_400 }), (seconds) => {
        const bucket = deadlineBucketForSeconds(seconds);
        expect(['sprint', 'session', 'multi_day', 'untimed']).toContain(bucket);
        if (seconds <= 0) expect(bucket).toBe('untimed');
        else if (seconds <= 45 * 60) expect(bucket).toBe('sprint');
        else if (seconds <= 12 * 3600) expect(bucket).toBe('session');
        else expect(bucket).toBe('multi_day');
      }),
      fcOptions
    );
  });
});

describe('loan catalog fuzz', { timeout: fuzzTimeout(120_000) }, () => {
  it('every offer is well-formed and unique per port', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 24 }), (seed) => {
        const state = deepFreeze(createInitialGameState(seed));
        const offers = getPortLoanOffers(state, PORT_ID);
        expect(offers.length).toBeLessThanOrEqual(LOAN_OFFERS_PER_PORT);
        const ids = new Set<string>();
        for (const offer of offers) {
          expect(
            Number.isInteger(offer.principalCredits) &&
              offer.principalCredits >= 100 &&
              offer.principalCredits <= 1000,
            `principal ${offer.principalCredits}`
          ).toBe(true);
          expect([24, 72, 168]).toContain(offer.termHours);
          expect(
            offer.interestRate >= 0.05 && offer.interestRate <= 0.25,
            `rate ${offer.interestRate}`
          ).toBe(true);
          expect(offer.totalInterestCredits).toBe(
            Math.round(offer.principalCredits * offer.interestRate)
          );
          expect(offer.totalOwedCredits).toBe(offer.principalCredits + offer.totalInterestCredits);
          expect(ids.has(offer.id), `duplicate loan offer id ${offer.id}`).toBe(false);
          ids.add(offer.id);
          expect(offer.systemId).toBe(PORT_ID);
        }
      }),
      fcOptions
    );
  });

  it('offers are empty away from a spaceport', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 24 }),
        fc.string({ minLength: 1, maxLength: 6 }),
        (seed, systemId) => {
          const state = deepFreeze(createInitialGameState(seed));
          const node = state.universeNodes[systemId];
          const offers = getPortLoanOffers(state, systemId);
          if (!node?.hasSpaceport) {
            expect(offers).toHaveLength(0);
          }
        }
      ),
      fcOptions
    );
  });
});

describe('loan arithmetic fuzz', { timeout: fuzzTimeout(120_000) }, () => {
  it('scheduledInstallment splits principal and interest and closes at the term', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 100, max: 1000 }),
        fc.constantFrom(24, 72, 168),
        fc.integer({ min: 5, max: 25 }).map((n) => n / 100),
        fc.integer({ min: 0, max: 30 }),
        (principal, termHours, rate, hoursBilled) => {
          const loan = activeLoan({
            principalCredits: principal,
            termHours,
            interestRate: rate,
            totalInterestCredits: Math.round(principal * rate),
            totalOwedCredits: principal + Math.round(principal * rate),
            remainingPrincipalCredits: principal,
            hoursBilled: Math.min(hoursBilled, termHours),
          });
          const bill = scheduledInstallment(loan);
          expect(bill.principalCredits >= 0).toBe(true);
          expect(bill.interestCredits >= 0).toBe(true);
          expect(bill.totalCredits).toBe(bill.principalCredits + bill.interestCredits);
          const isLast = loan.hoursBilled + 1 >= loan.termHours;
          expect(bill.closesLoan).toBe(isLast);
          if (!isLast) {
            expect(bill.totalCredits).toBeGreaterThan(0);
          }
        }
      ),
      fcOptions
    );
  });

  it('remainingOwedCredits and getLoanPayoffCredits stay within total owed', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 100, max: 1000 }),
        fc.constantFrom(24, 72, 168),
        fc.integer({ min: 5, max: 25 }).map((n) => n / 100),
        fc.integer({ min: 0, max: 30 }),
        fc.integer({ min: 0, max: 1000 }),
        (principal, termHours, rate, hoursBilled, interestPaid) => {
          const totalInterest = Math.round(principal * rate);
          const loan = activeLoan({
            principalCredits: principal,
            termHours,
            interestRate: rate,
            totalInterestCredits: totalInterest,
            totalOwedCredits: principal + totalInterest,
            remainingPrincipalCredits: principal,
            interestPaidCredits: Math.min(interestPaid, totalInterest),
            hoursBilled: Math.min(hoursBilled, termHours),
          });
          const owed = remainingOwedCredits(loan);
          expect(owed >= 0).toBe(true);
          expect(owed).toBeLessThanOrEqual(loan.totalOwedCredits);
          const payoff = getLoanPayoffCredits(loan);
          expect(payoff >= 0).toBe(true);
        }
      ),
      fcOptions
    );
  });

  it('aggregate finance helpers are non-negative', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 5 }), { minLength: 0, maxLength: 5 }),
        fc.integer({ min: 0, max: 10000 }),
        (loans, seconds) => {
          const loanList = loans.map((_, i) => activeLoan({ id: `loan-${i}` }));
          expect(loanInstallmentsDueWithin(loanList, seconds) >= 0).toBe(true);
          expect(hourlyDebtServiceCredits(loanList) >= 0).toBe(true);
          for (const loan of loanList) {
            expect(computePendingLoanCredits(loan) >= 0).toBe(true);
          }
        }
      ),
      fcOptions
    );
  });
});

describe('static price fuzz', { timeout: fuzzTimeout(120_000) }, () => {
  it('getStaticAverageElementPrice and cargoValueAtStaticAverages are finite and non-negative', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 24 }),
        fc.constantFrom(...ELEMENTS.map((element) => element.symbol)),
        fc.array(
          fc.tuple(
            fc.constantFrom(...ELEMENTS.map((element) => element.symbol)),
            fc.integer({ min: 0, max: 50 })
          ),
          { maxLength: 6 }
        ),
        (seed, symbol, cargoEntries) => {
          const state = deepFreeze(createInitialGameState(seed));
          const price = getStaticAverageElementPrice(state, symbol);
          expect(Number.isFinite(price) && price >= 0).toBe(true);
          const cargo: Record<string, number> = {};
          for (const [s, q] of cargoEntries) cargo[s] = (cargo[s] ?? 0) + q;
          const value = cargoValueAtStaticAverages({ ...state, cargo });
          expect(Number.isFinite(value) && value >= 0).toBe(true);
        }
      ),
      fcOptions
    );
  });
});
