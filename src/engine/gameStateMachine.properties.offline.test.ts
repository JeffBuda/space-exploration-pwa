/**
 * (G) Offline progression invariants, and (H) duration formatting.
 *
 * Offline:
 * - Resolving two elapsed times t1 <= t2 from the same saved state: energy at
 *   t2 is never lower than at t1 (passive solar regen only adds), discovered
 *   element ids never shrink, and elapsedSeconds is monotonic.
 * - Resolving with elapsed 0 (equal timestamps, missing/backwards clock)
 *   returns the state unchanged (toEqual).
 *
 * Formatting:
 * - `formatElapsedDuration` / `formatElapsedDurationDHMS` return a non-empty
 *   string for non-negative seconds; `formatElapsedDuration(0)` is the zero
 *   duration; `DD:HH:MM:SS` round-trips total seconds; `DHMS` re-parses to
 *   the same total seconds.
 *
 * Pure engine only: no React / DOM, no `Date.now()` / `Math.random()`.
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  resolveOfflineProgression,
  formatElapsedDuration,
  formatElapsedDurationDHMS,
} from './offlineProgression';
import { type GameState } from './gameStateMachine';
import { deepFreeze } from '@/test/deepFreeze';
import { miningState } from '@/test/gameFixtures';
import { fuzzRuns, fuzzSeed } from '@/test/fuzzBudget';

const NUM_RUNS = fuzzRuns(200);
const FUZZ_SEED = fuzzSeed(20261209);
const fcOptions = { numRuns: NUM_RUNS, seed: FUZZ_SEED } as const;

const SAVED_MS = 1_000; // > 0, so a real clock is assumed

describe('offline progression monotonicity', () => {
  it('later resolution never loses energy or discovered elements from the same save', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 3 * 86_400_000 }),
        fc.integer({ min: 0, max: 3 * 86_400_000 }),
        (t1, t2) => {
          const earlier = Math.min(t1, t2);
          const later = Math.max(t1, t2);
          const start: GameState = deepFreeze(
            miningState({
              miningElement: 'Fe',
              miningProgressSeconds: 0,
              cargo: {},
              currentEnergy: 0,
            })
          );
          const resolvedEarly = resolveOfflineProgression(start, SAVED_MS + earlier, SAVED_MS);
          const resolvedLate = resolveOfflineProgression(start, SAVED_MS + later, SAVED_MS);

          expect(resolvedLate.state.currentEnergy).toBeGreaterThanOrEqual(
            resolvedEarly.state.currentEnergy
          );
          expect(
            resolvedEarly.state.discoveredElementIds.every((id) =>
              resolvedLate.state.discoveredElementIds.includes(id)
            ),
            'discovered only grows'
          ).toBe(true);
          expect(resolvedLate.elapsedSeconds).toBeGreaterThanOrEqual(resolvedEarly.elapsedSeconds);
        }
      ),
      fcOptions
    );
  });
});

describe('offline zero-elapsed identity', () => {
  it('equal timestamps, or a missing/backwards clock, resolve to the same state', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 30 * 86_400_000 }),
        fc.integer({ min: -30 * 86_400_000, max: 30 * 86_400_000 }),
        (nowMs, lastSavedMs) => {
          const start: GameState = deepFreeze(miningState({ miningElement: 'Fe' }));

          // A missing (0) or backwards clock means zero elapsed time.
          if (lastSavedMs <= 0 || nowMs < lastSavedMs) {
            const resolved = resolveOfflineProgression(start, nowMs, lastSavedMs);
            expect(resolved.elapsedMs).toBe(0);
            expect(resolved.state).toEqual(start);
            return;
          }

          // Equal timestamps: zero elapsed, and the whole resolution is identity.
          const identical = resolveOfflineProgression(start, nowMs, nowMs);
          expect(identical).toEqual({
            state: start,
            showWelcomeBack: false,
            elapsedMs: 0,
            elapsedSeconds: 0,
            summary: { energyRecharged: 0 },
          });
        }
      ),
      fcOptions
    );
  });
});

describe('duration formatting', () => {
  it('returns a non-empty string for non-negative seconds', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 7 * 86_400 }), (seconds) => {
        expect(typeof formatElapsedDuration(seconds)).toBe('string');
        expect(formatElapsedDuration(seconds).length).toBeGreaterThan(0);
        expect(typeof formatElapsedDurationDHMS(seconds)).toBe('string');
        expect(formatElapsedDurationDHMS(seconds).length).toBeGreaterThan(0);
      }),
      fcOptions
    );
  });

  it('renders the zero duration', () => {
    expect(formatElapsedDuration(0)).toBe('00:00:00:00');
    expect(formatElapsedDurationDHMS(0)).toBe('0s');
  });

  it('DD:HH:MM:SS round-trips the total seconds', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 7 * 86_400 }), (seconds) => {
        const text = formatElapsedDuration(seconds);
        const [d, h, m, s] = text.split(':').map(Number);
        expect(d * 86400 + h * 3600 + m * 60 + s).toBe(seconds);
      }),
      fcOptions
    );
  });

  it('DHMS re-parses to the same total seconds', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 7 * 86_400 }), (seconds) => {
        const text = formatElapsedDurationDHMS(seconds);
        let total = 0;
        for (const part of text.split(' ')) {
          const unit = part.slice(-1);
          const value = Number(part.slice(0, -1));
          if (unit === 'd') total += value * 86400;
          else if (unit === 'h') total += value * 3600;
          else if (unit === 'm') total += value * 60;
          else total += value;
        }
        expect(total).toBe(seconds);
      }),
      fcOptions
    );
  });
});
