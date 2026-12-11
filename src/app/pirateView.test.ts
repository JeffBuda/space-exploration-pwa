import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import type { GameState } from '@/engine/gameStateMachine.types';
import { computePirateToll } from '@/engine/pirates';
import type { RouteEdge, StarNode } from '@/engine/mapTypes';
import { ambushStakes, lossTeaching } from './pirateView';

const node = (id: string, name: string): StarNode => ({
  id,
  name,
  x: 0,
  y: 0,
  isDiscovered: true,
  hasSpaceport: false,
  isFrontier: false,
  safety: 'Safe',
  bodyCount: 1,
  resourceHints: [],
});
const LANE: RouteEdge = {
  id: 'a--b',
  sourceId: 'a',
  targetId: 'b',
  distanceLY: 3,
  hasPirates: true,
};

function struck(overrides: Partial<GameState> = {}): GameState {
  return {
    ...createInitialGameState('pirate-view'),
    gamePhase: 'PIRATE_LOSS',
    universeNodes: { a: node('a', 'Alpha'), b: node('b', 'Beta') },
    universeEdges: [LANE],
    currentLocationId: 'a',
    activeHop: { fromNodeId: 'a', toNodeId: 'b', remainingSeconds: 120, energyCost: 3 },
    knownPirateEdgeIds: ['a--b'],
    ...overrides,
  };
}

describe('ambushStakes', () => {
  it('names the half-stack the engine will take, by element name', () => {
    const cargo = { Au: 4, Fe: 10 };
    const [[symbol, qty]] = Object.entries(computePirateToll(cargo));
    expect(symbol).toBe('Au');
    expect(ambushStakes(cargo)).toBe(`Lose ${qty} × Gold — half of your most valuable stack`);
  });

  it('warns of the energy penalty when the hold is empty', () => {
    expect(ambushStakes({})).toBe('Empty hold: −5 EN');
  });
});

describe('lossTeaching', () => {
  it('says the lane is marked pirated and gives the Next strip objective', () => {
    const teaching = lossTeaching(struck());
    expect(teaching.laneLine).toBe('Alpha → Beta is now marked ☠ on your chart');
    expect(teaching.nextStep.title).toBe('Accept the pirate toll');
  });

  it('claims no mark when the lane is not on the known-pirated list', () => {
    expect(lossTeaching(struck({ knownPirateEdgeIds: [] })).laneLine).toBeNull();
  });

  it('has no lane line when no hop is in flight', () => {
    expect(lossTeaching(struck({ activeHop: null })).laneLine).toBeNull();
  });
});
