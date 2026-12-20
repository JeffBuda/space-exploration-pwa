/**
 * (C) Contract invariants.
 *
 * - Accepting then completing the same listing nets exactly `bid` (the deposit
 *   is returned) and leaves `activeContracts` empty.
 * - `advanceContractsBySeconds`: remaining seconds never negative, decrease by
 *   exactly the delta, and `newlyExpiredNotices` returns exactly the contracts
 *   whose remaining time reached 0; non-positive delta is a no-op.
 * - `DISMISS_EXPIRED_CONTRACT_NOTICE` removes the notice by id (undefined
 *   payload clears all).
 *
 * Pure engine only: no React / DOM, no `Date.now()` / `Math.random()`.
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { gameReducer } from '@/game/gameReducer';
import { type ActiveContract } from './gameStateMachine';
import { advanceContractsBySeconds, newlyExpiredNotices } from './gameStateMachine.contracts';
import { deepFreeze } from '@/test/deepFreeze';
import { CONTRACT_CATALOG, jobBoard } from '@/test/gameFixtures';
import { fuzzRuns, fuzzSeed } from '@/test/fuzzBudget';

const PORT_ID = 'sol';
const LISTINGS = CONTRACT_CATALOG.filter((listing) => listing.originSystemId === PORT_ID);
const NUM_RUNS = fuzzRuns(200);
const FUZZ_SEED = fuzzSeed(20261209);
const fcOptions = { numRuns: NUM_RUNS, seed: FUZZ_SEED } as const;

describe('contract listings', () => {
  it('the seeded port exposes local listings', () => {
    expect(LISTINGS.length).toBeGreaterThan(0);
  });
});

describe('accept then complete', () => {
  it('nets exactly bid (deposit returned) and leaves no active contract', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...LISTINGS),
        fc.integer({ min: 0, max: 1_000_000 }),
        (listing, credits) => {
          const pre = deepFreeze({
            ...jobBoard,
            credits,
            currentLocationId: listing.originSystemId,
          }); // gamePhase: SPACEPORT_JOB_BOARD

          const accepted = gameReducer(pre, {
            type: 'ACCEPT_CONTRACT',
            payload: { contract: listing },
          });
          if (pre.credits < listing.depositCredits) {
            expect(accepted).toEqual(pre);
            return;
          }
          expect(accepted.activeContracts).toHaveLength(1);
          expect(accepted.activeContracts[0]?.id).toBe(listing.id);
          expect(accepted.credits).toBe(pre.credits - listing.depositCredits);

          const cargo =
            listing.kind === 'element_supply' && listing.elementSymbol
              ? { [listing.elementSymbol]: listing.elementQuantity ?? 0 }
              : {};
          const ready = deepFreeze({
            ...accepted,
            currentLocationId: listing.destinationSystemId,
            gamePhase: 'STAR_SYSTEM_HUB' as const,
            cargo,
          });
          const completed = gameReducer(ready, {
            type: 'COMPLETE_CONTRACT',
            payload: { contractId: listing.id },
          });
          expect(completed.activeContracts).toHaveLength(0);
          expect(completed.credits).toBe(pre.credits + listing.bidCredits);
        }
      ),
      fcOptions
    );
  });
});

describe('advanceContractsBySeconds', () => {
  it('never goes negative, decreases by exactly the delta, and notices match expiries', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 1, max: 1_000 }), { minLength: 1, maxLength: 6 }),
        fc.integer({ min: -100, max: 2_000 }),
        (remainingList, delta) => {
          const base = LISTINGS[0];
          const active: ActiveContract[] = remainingList.map(
            (remaining, index) =>
              ({
                ...base,
                id: `contract-${index}`,
                acceptedAtElapsedSeconds: 0,
                remainingSeconds: remaining,
              }) satisfies ActiveContract
          );
          const pre = deepFreeze({
            ...jobBoard,
            elapsedSeconds: 100,
            activeContracts: active,
          });
          const after = advanceContractsBySeconds(pre, delta);
          if (!Number.isFinite(delta) || delta <= 0) {
            expect(after).toBe(pre);
            return;
          }
          expect(after.elapsedSeconds).toBe(pre.elapsedSeconds + delta);
          for (const contract of after.activeContracts) {
            if (contract.remainingSeconds !== null) {
              expect(contract.remainingSeconds).toBeGreaterThanOrEqual(0);
              const before = active.find((c) => c.id === contract.id);
              if (
                before !== undefined &&
                before.remainingSeconds !== null &&
                before.remainingSeconds > delta
              ) {
                expect(contract.remainingSeconds).toBe(before.remainingSeconds - delta);
              }
            }
          }
          const notices = newlyExpiredNotices(pre, after);
          const expectedExpired = active.filter(
            (c) => c.remainingSeconds !== null && c.remainingSeconds <= delta
          );
          expect(notices).toHaveLength(expectedExpired.length);
          for (const notice of notices) {
            expect(expectedExpired.some((c) => c.id === notice.id)).toBe(true);
          }
        }
      ),
      fcOptions
    );
  });
});

describe('dismiss expired contract notice', () => {
  it('removes the notice by id, and an undefined payload clears all', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 1, max: 100 }), { minLength: 1, maxLength: 5 }),
        fc.integer({ min: -100, max: 2_000 }),
        (remainingList, delta) => {
          const base = LISTINGS[0];
          const active: ActiveContract[] = remainingList.map(
            (remaining, index) =>
              ({
                ...base,
                id: `contract-${index}`,
                acceptedAtElapsedSeconds: 0,
                remainingSeconds: remaining,
              }) satisfies ActiveContract
          );
          const pre = deepFreeze({
            ...jobBoard,
            elapsedSeconds: 100,
            activeContracts: active,
          });
          const after = advanceContractsBySeconds(pre, delta);
          if (after.recentExpiredContracts.length === 0) return;
          const target = after.recentExpiredContracts[0];
          const dismissed = gameReducer(after, {
            type: 'DISMISS_EXPIRED_CONTRACT_NOTICE',
            payload: { contractId: target.id },
          });
          expect(dismissed.recentExpiredContracts).toHaveLength(
            after.recentExpiredContracts.length - 1
          );
          expect(dismissed.recentExpiredContracts.some((notice) => notice.id === target.id)).toBe(
            false
          );
          const cleared = gameReducer(dismissed, {
            type: 'DISMISS_EXPIRED_CONTRACT_NOTICE',
            payload: {},
          });
          expect(cleared.recentExpiredContracts).toEqual([]);
        }
      ),
      fcOptions
    );
  });
});
