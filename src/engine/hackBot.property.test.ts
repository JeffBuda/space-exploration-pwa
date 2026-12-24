import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { PROPERTY_RUNS } from '@/test/propertyBudget';
import { HACK_BOT_DWELL_SECONDS, freighterNodeAt, routePeriodSeconds } from './hackBotRoute';
import { generateArbitrageBotScript } from './hackBotTemplates';
import { validateHackBotScript } from './hackBotExecutor';
import { loopOfPath } from './hackBotSeeding';
import type { RouteEdge } from './mapTypes';

const ids = fc.stringMatching(/^[a-z][a-z0-9-]{0,11}$/);

const edgesOf = (route: readonly string[], distanceLY: number): RouteEdge[] =>
  route.map((from, index) => ({
    id: `e${String(index)}`,
    sourceId: from,
    targetId: route[(index + 1) % route.length] ?? from,
    distanceLY,
    hasPirates: false,
  }));

const routes = fc.uniqueArray(ids, { minLength: 2, maxLength: 5 });

describe('freighter clock properties', () => {
  it('repeats exactly after one loop', () => {
    fc.assert(
      fc.property(
        routes,
        fc.integer({ min: 1, max: 40 }),
        fc.integer({ min: 0, max: 100_000 }),
        fc.integer({ min: 0, max: 5_000 }),
        (route, distanceLY, elapsed, phase) => {
          const edges = edgesOf(route, distanceLY);
          const bot = { route, phaseSeconds: phase };
          const period = routePeriodSeconds(route, edges);
          expect(freighterNodeAt(bot, edges, elapsed + period)).toBe(
            freighterNodeAt(bot, edges, elapsed)
          );
        }
      ),
      { numRuns: PROPERTY_RUNS }
    );
  });

  it('is docked at the first node for the whole opening dwell at phase zero', () => {
    fc.assert(
      fc.property(
        routes,
        fc.integer({ min: 1, max: 40 }),
        fc.integer({ min: 0, max: HACK_BOT_DWELL_SECONDS - 1 }),
        (route, distanceLY, elapsed) => {
          const bot = { route, phaseSeconds: 0 };
          expect(freighterNodeAt(bot, edgesOf(route, distanceLY), elapsed)).toBe(route[0]);
        }
      ),
      { numRuns: PROPERTY_RUNS }
    );
  });

  it('only ever reports a node of its route, or the lane between them', () => {
    fc.assert(
      fc.property(
        routes,
        fc.integer({ min: 1, max: 40 }),
        fc.integer({ min: 0, max: 200_000 }),
        (route, distanceLY, elapsed) => {
          const node = freighterNodeAt(
            { route, phaseSeconds: 0 },
            edgesOf(route, distanceLY),
            elapsed
          );
          expect(node === null || route.includes(node)).toBe(true);
        }
      ),
      { numRuns: PROPERTY_RUNS }
    );
  });
});

describe('loop properties', () => {
  it('starts and ends the lane path unchanged and never repeats its far end', () => {
    fc.assert(
      fc.property(routes, (path) => {
        const loop = loopOfPath(path);
        expect(loop.slice(0, path.length)).toEqual(path);
        expect(loop.filter((node) => node === path[path.length - 1])).toHaveLength(1);
        expect(loop).toHaveLength(Math.max(1, 2 * path.length - 2));
      }),
      { numRuns: PROPERTY_RUNS }
    );
  });
});

describe('generated script properties', () => {
  it('is deterministic and always passes the arm check for its own account', () => {
    fc.assert(
      fc.property(ids, ids, ids, fc.integer({ min: 1, max: 99 }), (home, away, label, batchQty) => {
        const params = {
          homePortId: home,
          awayPortId: away,
          symbol: 'Fe',
          dummyAccountLabel: `ACCT-${label}`,
          batchQty,
        };
        const script = generateArbitrageBotScript(params);
        expect(generateArbitrageBotScript(params)).toBe(script);
        expect(validateHackBotScript(script, params.dummyAccountLabel)).toEqual({ ok: true });
      }),
      { numRuns: PROPERTY_RUNS }
    );
  });
});
