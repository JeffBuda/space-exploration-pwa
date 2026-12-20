/**
 * Property-based fuzzing (fast-check) for `generateUniverseFromSeed`.
 *
 * Generates universes across randomized seeds and system counts and asserts the
 * structural invariants the generator must always satisfy:
 *
 *  - every edge references existing nodes, no self-loops, `distanceLY > 0`
 *  - every system has `>= 1` body
 *  - every body minable element is a valid Periodic Table symbol
 *  - lanes touching `sol` are pirate-immune (`hasPirates === false`)
 *  - all 118 Periodic Table elements are covered on at least one Safe body
 *  - `sol` is always revealed and pre-scanned
 *
 * Pure engine only: no React / DOM, no `Date.now()` / `Math.random()`. Runs are
 * seeded (`FUZZ_SEED` overrides) so a failure prints a reproducible counterexample.
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { generateUniverseFromSeed } from './universeGenerator';
import { FULL_PERIODIC_ELEMENTS } from './universeElements';
import { ELEMENTS } from '@/lib/elements';
import { deepFreeze } from '@/test/deepFreeze';
import { fuzzRuns, fuzzSeed } from '@/test/fuzzBudget';

const NUM_RUNS = fuzzRuns(200);
const FUZZ_SEED = fuzzSeed(20261209);
const fcOptions = { numRuns: NUM_RUNS, seed: FUZZ_SEED } as const;

const VALID_SYMBOLS = new Set(ELEMENTS.map((element) => element.symbol));

describe('generateUniverseFromSeed structural invariants', () => {
  it('every edge references existing nodes, has no self-loops, and positive distance', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 24 }),
        fc.integer({ min: 12, max: 60 }),
        (seed, systemCount) => {
          const universe = deepFreeze(generateUniverseFromSeed(seed, systemCount));
          const nodeIds = new Set(Object.keys(universe.universeNodes));
          for (const edge of universe.universeEdges) {
            expect(nodeIds.has(edge.sourceId), `edge source ${edge.sourceId} missing`).toBe(true);
            expect(nodeIds.has(edge.targetId), `edge target ${edge.targetId} missing`).toBe(true);
            expect(edge.sourceId).not.toBe(edge.targetId);
            expect(
              Number.isFinite(edge.distanceLY) && edge.distanceLY > 0,
              `edge distance ${edge.distanceLY}`
            ).toBe(true);
          }
          expect(universe.universeEdges.length).toBeGreaterThan(0);
        }
      ),
      fcOptions
    );
  });

  it('every system has at least one body with only valid element symbols', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 24 }),
        fc.integer({ min: 12, max: 60 }),
        (seed, systemCount) => {
          const universe = deepFreeze(generateUniverseFromSeed(seed, systemCount));
          for (const nodeId of Object.keys(universe.universeNodes)) {
            const bodies = universe.universeBodies[nodeId];
            expect(
              Array.isArray(bodies) && bodies.length > 0,
              `system ${nodeId} has no bodies`
            ).toBe(true);
            for (const body of bodies ?? []) {
              for (const symbol of body.minableElements) {
                expect(
                  VALID_SYMBOLS.has(symbol),
                  `body ${body.id} has invalid element ${symbol}`
                ).toBe(true);
              }
            }
          }
        }
      ),
      fcOptions
    );
  });

  it('lanes touching sol are pirate-immune', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 24 }),
        fc.integer({ min: 12, max: 60 }),
        (seed, systemCount) => {
          const universe = deepFreeze(generateUniverseFromSeed(seed, systemCount));
          for (const edge of universe.universeEdges) {
            if (edge.sourceId === 'sol' || edge.targetId === 'sol') {
              expect(edge.hasPirates, `sol lane ${edge.id} must be pirate-immune`).toBe(false);
            }
          }
        }
      ),
      fcOptions
    );
  });

  it('all 118 elements are covered on at least one Safe minable body', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 24 }),
        fc.integer({ min: 12, max: 60 }),
        (seed, systemCount) => {
          const universe = deepFreeze(generateUniverseFromSeed(seed, systemCount));
          const covered = new Set(
            Object.values(universe.universeBodies).flatMap((bodies) =>
              bodies
                .filter((body) => body.safety === 'Safe')
                .flatMap((body) => body.minableElements)
            )
          );
          for (const element of FULL_PERIODIC_ELEMENTS) {
            expect(
              covered.has(element.symbol),
              `element ${element.symbol} not covered on a Safe body`
            ).toBe(true);
          }
        }
      ),
      fcOptions
    );
  });

  it('sol is always revealed and pre-scanned', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 24 }),
        fc.integer({ min: 12, max: 60 }),
        (seed, systemCount) => {
          const universe = deepFreeze(generateUniverseFromSeed(seed, systemCount));
          expect(universe.revealedNodeIds).toContain('sol');
          expect(universe.scannedSystemIds).toContain('sol');
          expect(universe.originalSeed).toBe(
            seed.trim().length > 0 ? seed.trim() : 'sol-prime-001'
          );
        }
      ),
      fcOptions
    );
  });

  it('same seed and system count always produce an identical universe', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 24 }),
        fc.integer({ min: 12, max: 60 }),
        (seed, systemCount) => {
          expect(generateUniverseFromSeed(seed, systemCount)).toEqual(
            generateUniverseFromSeed(seed, systemCount)
          );
        }
      ),
      fcOptions
    );
  });
});
