import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createInitialGameState, type GameState } from './gameStateMachine';
import { miningCycleSeconds } from './mining';
import { gameReducer } from '@/game/gameReducer';

const tick = (seconds: number) =>
  ({ type: 'TICK', payload: { deltaMs: seconds * 1000, deltaSeconds: seconds } }) as const;

const normalize = (state: GameState): string =>
  JSON.stringify(state, (_key, value: unknown) =>
    typeof value === 'number' ? Math.round(value * 1e6) / 1e6 : value
  );

function tickInPieces(state: GameState, totalSeconds: number, weights: number[]): GameState {
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
  return weights.reduce(
    (current, weight) => gameReducer(current, tick((weight / weightSum) * totalSeconds)),
    state
  );
}

const base = createInitialGameState('tick-invariance');
const body = (base.universeBodies[base.currentLocationId] ?? [])[0];
const clearLane = base.universeEdges.find((edge) => !edge.hasPirates);
if (!body || !clearLane) throw new Error('test setup: seed has no body or clear lane');

interface PhaseCase {
  readonly name: string;
  readonly state: GameState;
  readonly phaseSeconds: number;
}

const FE_CYCLE = miningCycleSeconds('Fe');

const PHASES: readonly PhaseCase[] = [
  {
    name: 'transit',
    phaseSeconds: 60,
    state: {
      ...base,
      gamePhase: 'IN_TRANSIT',
      currentLocationId: clearLane.sourceId,
      activeRoute: [clearLane.targetId],
      activeHop: {
        fromNodeId: clearLane.sourceId,
        toNodeId: clearLane.targetId,
        remainingSeconds: 60,
        totalSeconds: 60,
        energyCost: 2,
      },
    },
  },
  {
    name: 'scan',
    phaseSeconds: 30,
    state: {
      ...base,
      gamePhase: 'ORBITING_BODY',
      selectedBodyId: body.id,
      scanRemainingSeconds: 30,
    },
  },
  {
    name: 'landing',
    phaseSeconds: 20,
    state: {
      ...base,
      gamePhase: 'LANDING_APPROACH',
      selectedBodyId: body.id,
      descentRemainingSeconds: 20,
    },
  },
  {
    name: 'ambush',
    phaseSeconds: 10,
    state: { ...base, gamePhase: 'PIRATE_ENCOUNTER' },
  },
  {
    name: 'mining',
    phaseSeconds: FE_CYCLE * 3,
    state: { ...base, gamePhase: 'LANDED_MINING', miningElement: 'Fe', miningProgressSeconds: 0 },
  },
];

const SHARES_OF_PHASE = [0.1, 0.5, 0.99, 1] as const;
const weightsArb = fc.array(fc.double({ min: 0.001, max: 1, noNaN: true }), {
  minLength: 1,
  maxLength: 40,
});

describe('tick-size invariance inside one phase', () => {
  it.each(PHASES)('$name: any split of one tick gives the same state', (phase) => {
    fc.assert(
      fc.property(fc.constantFrom(...SHARES_OF_PHASE), weightsArb, (share, weights) => {
        const total = phase.phaseSeconds * share;
        const whole = normalize(gameReducer(phase.state, tick(total)));
        expect(normalize(tickInPieces(phase.state, total, weights))).toBe(whole);
      })
    );
  });

  it('ends a 30 s scan after 1800 ticks of 1/60 s', () => {
    const scanning = PHASES.find((phase) => phase.name === 'scan')?.state;
    if (!scanning) throw new Error('test setup: no scan phase');
    const scanned = tickInPieces(
      scanning,
      30,
      Array.from({ length: 1800 }, () => 1)
    );
    expect(scanned.scanRemainingSeconds).toBe(0);
    expect(scanned.scannedBodyIds).toContain(body.id);
  });

  it('yields one unit when mining ticks add up to exactly one cycle', () => {
    const mining = PHASES.find((phase) => phase.name === 'mining')?.state;
    if (!mining) throw new Error('test setup: no mining phase');
    const mined = tickInPieces(
      mining,
      FE_CYCLE,
      Array.from({ length: 1800 }, () => 1)
    );
    expect(mined.cargo.Fe).toBe(1);
    expect(mined.miningProgressSeconds).toBe(0);
  });
});
