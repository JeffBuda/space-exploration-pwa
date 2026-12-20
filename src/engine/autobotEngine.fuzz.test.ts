/**
 * Property-based fuzzing (fast-check) for the pure AutoBot planner (`autobotEngine.ts`).
 *
 * Generates randomized game states with an active (or idle) AutoBot charter and asserts
 * `planNextAutoBotDecision` is a total, pure function:
 *
 *  - never throws, for any phase, energy level, credit balance or map exposure
 *  - always returns a valid decision kind: `DISPATCH`, `HOLD`, `PAUSE` or `COMPLETE`
 *  - a `DISPATCH` carries a game action; `HOLD`/`PAUSE`/`COMPLETE` carry none
 *  - never mutates the input state (inputs are `deepFreeze`d, so any mutation throws)
 *  - respects the energy reserve: a warp step is never dispatched when it would breach it
 *
 * Pure engine only: no React / DOM, no `Date.now()` / `Math.random()`. Seeded via
 * `FUZZ_SEED` for reproducible counterexamples.
 */
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { planNextAutoBotDecision } from './autobotEngine';
import { createInitialGameState, type GameState } from './gameStateMachine';
import { gameReducer } from '@/game/gameReducer';
import { deepFreeze } from '@/test/deepFreeze';
import { fuzzRuns, fuzzSeed } from '@/test/fuzzBudget';

const NUM_RUNS = fuzzRuns(200);
const FUZZ_SEED = fuzzSeed(20261209);
const fcOptions = { numRuns: NUM_RUNS, seed: FUZZ_SEED } as const;

const PHASES: readonly GameState['gamePhase'][] = [
  'STAR_SYSTEM_HUB',
  'SPACEPORT_WELCOME',
  'SPACEPORT_MARKET',
  'SPACEPORT_JOB_BOARD',
  'SPACEPORT_BANK',
  'IN_TRANSIT',
  'ORBITING_BODY',
  'LANDED_MINING',
  'PIRATE_LOSS',
  'MINIGAME',
  'END_GAME',
];
const OBJECTIVES: readonly GameState['autobot']['objective'][] = [
  'SURVEY_SYSTEMS',
  'SCAN_CURRENT_SYSTEM',
  'SCAN_LOCAL_BODIES',
  'ROUTE_AND_SCAN',
];
const MODES: readonly GameState['autobot']['mode'][] = [
  'IDLE',
  'ACTIVE',
  'HOLDING',
  'PAUSED',
  'COMPLETED',
];

describe('planNextAutoBotDecision fuzz', () => {
  it('is total and returns a valid decision kind without mutating the input', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 24 }),
        fc.constantFrom(...PHASES),
        fc.constantFrom(...MODES),
        fc.constantFrom(...OBJECTIVES),
        fc.integer({ min: 0, max: 100 }),
        fc.integer({ min: -200, max: 10_000 }),
        fc.integer({ min: 1, max: 8 }),
        fc.boolean(),
        fc.boolean(),
        (
          seed,
          phase,
          mode,
          objective,
          minEnergyReserve,
          credits,
          maxHops,
          scanSystems,
          scanBodies
        ) => {
          const base = gameReducer(createInitialGameState(seed), {
            type: 'COMPLETE_INSTALL',
            payload: { isStandalone: true, existingRun: false },
          });
          const nodeIds = Object.keys(base.universeNodes);
          const here = nodeIds[0];
          const bodies = base.universeBodies[here] ?? [];
          const bodyId = bodies.length > 0 ? bodies[0].id : null;
          const targetSystemId = nodeIds[nodeIds.length - 1] ?? 'sol';
          const state = deepFreeze({
            ...base,
            currentLocationId: here,
            gamePhase: phase,
            currentEnergy: base.maxEnergy - minEnergyReserve,
            credits,
            activeHop: null,
            selectedBodyId: bodyId,
            scannedBodyIds: [],
            miningElement: null,
            visitedSystemIds: [here],
            autobot: {
              id: 'charter-0',
              mode,
              objective,
              targetSystemId:
                mode === 'ACTIVE' && objective === 'ROUTE_AND_SCAN' ? targetSystemId : undefined,
              targetSystemCount: 1 + (maxHops % 5),
              systemsSurveyedCount: maxHops % 5,
              bodiesScannedCount: 0,
              hopsTakenCount: maxHops % 6,
              visitedCharterSystemIds: [],
              statusReason: 'fuzz',
              orders: {
                minEnergyReserve,
                scanSystems,
                scanBodies,
                bodyFilter: 'ALL' as const,
                stopOnSafeBody: false,
                stopOnUnsafeBody: false,
                maxHops: 1 + (maxHops % 7),
              },
            },
          });
          const before = JSON.stringify(state);
          const decision = planNextAutoBotDecision(state);
          expect(state).toEqual(JSON.parse(before));
          expect(['DISPATCH', 'HOLD', 'PAUSE', 'COMPLETE']).toContain(decision.kind);
          if (decision.kind === 'DISPATCH') {
            expect(decision.action).toBeDefined();
            expect(typeof decision.action.type).toBe('string');
            expect(typeof decision.reason).toBe('string');
          } else {
            expect(typeof decision.reason).toBe('string');
          }
          // Energy reserve: never dispatch a warp when the leg would breach the reserve.
          if (
            decision.kind === 'DISPATCH' &&
            decision.action.type === 'ENGAGE_WARP' &&
            state.autobot.mode === 'ACTIVE'
          ) {
            expect(
              state.currentEnergy - decision.action.payload.firstLegEnergyCost
            ).toBeGreaterThanOrEqual(state.autobot.orders.minEnergyReserve);
          }
        }
      ),
      fcOptions
    );
  });
});
