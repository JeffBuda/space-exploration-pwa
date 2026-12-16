import { describe, expect, it } from 'vitest';
import type { ActiveContract } from '@/engine/gameStateMachine.types';
import { buildCopilotState } from '@/test/copilotFixture';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { ELEMENTS } from '@/lib/elements';
import { getPortMarket, getPortsTrading } from '@/lib/market';
import {
  financePortGoal,
  financeSellDue,
  nearestKnownPort,
  sellableCargo,
  sellableCargoAt,
  sellableValue,
} from './finance';

const FE_SUPPLY_3: ActiveContract = {
  id: 'c-fe',
  kind: 'element_supply',
  distanceTier: 'local',
  deadlineBucket: 'untimed',
  elementSymbol: 'Fe',
  elementQuantity: 3,
  originSystemId: 'sol',
  destinationSystemId: 'kepler-186',
  hopCount: 1,
  timeLimitSeconds: null,
  bidCredits: 100,
  depositCredits: 10,
  acceptedAtElapsedSeconds: 0,
  remainingSeconds: null,
};

/** Credits -90 against the -100 bankruptcy limit: two hours of runway left. */
const BROKE = -90;

describe('sellableCargo', () => {
  it('keeps contract reservations in the hold and ranks by baseline value', () => {
    const state = buildCopilotState({
      cargo: { Fe: 5, Au: 2 },
      activeContracts: [FE_SUPPLY_3],
    });
    expect(sellableCargo(state)).toEqual([
      { symbol: 'Au', quantity: 2, baselineValue: 550 },
      { symbol: 'Fe', quantity: 2, baselineValue: 55 },
    ]);
    expect(sellableValue(state)).toBe(2 * 550 + 2 * 55);
  });

  it('is empty when every unit is reserved', () => {
    const state = buildCopilotState({ cargo: { Fe: 3 }, activeContracts: [FE_SUPPLY_3] });
    expect(sellableCargo(state)).toEqual([]);
    expect(financeSellDue(state)).toBe(false);
  });
});

describe('financeSellDue', () => {
  it('is due at a port on a short runway, whatever the stack is worth', () => {
    const state = buildCopilotState({
      gamePhase: 'SPACEPORT_MARKET',
      credits: BROKE,
      cargo: { Fe: 1 },
    });
    expect(financeSellDue(state)).toBe(true);
  });

  it('is due at a port with a valuable hold even on a healthy runway', () => {
    const state = buildCopilotState({ cargo: { Au: 2 } });
    expect(financeSellDue(state)).toBe(true);
  });

  it('is not due away from a port on a healthy runway', () => {
    const state = buildCopilotState({
      currentLocationId: 'kepler-186',
      cargo: { Au: 2 },
    });
    expect(financeSellDue(state)).toBe(false);
  });

  it('needs a worthwhile stack before travelling to a port, unless the runway is desperate', () => {
    const away = { currentLocationId: 'kepler-186' } as const;
    expect(financeSellDue(buildCopilotState({ ...away, credits: -60, cargo: { Fe: 1 } }))).toBe(
      false
    );
    expect(financeSellDue(buildCopilotState({ ...away, credits: BROKE, cargo: { Fe: 1 } }))).toBe(
      true
    );
    expect(financeSellDue(buildCopilotState({ ...away, credits: -60, cargo: { Au: 2 } }))).toBe(
      true
    );
  });
});

describe('nearestKnownPort', () => {
  it('finds the revealed port and ignores unrevealed ones', () => {
    const dist = new Map([
      ['sol', 3],
      ['tesla', 1],
    ]);
    const state = buildCopilotState({ currentLocationId: 'kepler-186' });
    expect(nearestKnownPort(state, dist)).toBe('sol');
    const hidden = buildCopilotState({
      currentLocationId: 'kepler-186',
      revealedNodeIds: ['kepler-186'],
    });
    expect(nearestKnownPort(hidden, dist)).toBeNull();
  });
});

describe('subset markets', () => {
  const world = createInitialGameState('sol-prime-001');
  const solListing = getPortMarket(world, 'sol').prices;
  const stranded = ELEMENTS.find(
    (el) => !(el.symbol in solListing) && getPortsTrading(world, el.symbol).length > 0
  );
  if (!stranded) throw new Error('Sol lists every element');
  const buyer = getPortsTrading(world, stranded.symbol)[0];
  const holding = {
    ...world,
    cargo: { [stranded.symbol]: 3 },
    credits: BROKE,
    revealedNodeIds: Object.keys(world.universeNodes),
  };

  it('counts only the stacks a port trades', () => {
    expect(sellableCargoAt(holding, 'sol')).toEqual([]);
    expect(sellableCargoAt(holding, buyer).map((stack) => stack.symbol)).toEqual([stranded.symbol]);
  });

  it('is not due at a port that does not buy the hold, but is due at one that does', () => {
    expect(financeSellDue(holding)).toBe(false);
    expect(financeSellDue({ ...holding, currentLocationId: buyer })).toBe(true);
  });

  it('heads for the nearest revealed port that buys the hold', () => {
    const dist = new Map([[buyer, 2]]);
    expect(financePortGoal(holding, dist)).toBe(buyer);
    expect(financePortGoal({ ...holding, cargo: {} }, dist)).toBeNull();
    expect(financePortGoal({ ...holding, credits: 100_000 }, dist)).toBeNull();
  });
});
