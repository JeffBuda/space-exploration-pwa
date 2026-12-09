import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { getAvailableContractsForPort } from '@/engine/contractEngine';
import type { GameState } from '@/engine/gameStateMachine.types';
import { tripTable } from '@/lib/contractTrip';
import {
  boardDestinations,
  buildActiveTray,
  buildContractCards,
  buildJobBoard,
} from './contractBoardView';

const WORLD = createInitialGameState('test-seed');
const BOARD: GameState = { ...WORLD, gamePhase: 'SPACEPORT_JOB_BOARD' };
const LISTINGS = getAvailableContractsForPort(BOARD, 'sol');
const FIRST = LISTINGS[0];

describe('tripTable', () => {
  it('finds the charted trip to each destination with its energy, time and distance', () => {
    const trips = tripTable(BOARD, [FIRST.destinationSystemId]);
    const trip = trips[FIRST.destinationSystemId];
    expect(trip?.path[0]).toBe('sol');
    expect(trip?.path.at(-1)).toBe(FIRST.destinationSystemId);
    expect(trip?.energy).toBeGreaterThan(0);
    expect(trip?.seconds).toBeGreaterThan(0);
    expect(trip?.lightYears).toBeGreaterThan(0);
  });

  it('is null for a destination with no charted route and a zero trip to here', () => {
    const trips = tripTable(BOARD, ['nowhere', 'sol']);
    expect(trips.nowhere).toBeNull();
    expect(trips.sol).toMatchObject({ path: ['sol'], energy: 0, seconds: 0 });
  });
});

describe('boardDestinations', () => {
  it('lists each listing and active destination once, sorted', () => {
    const held = { ...FIRST, id: 'held', acceptedAtElapsedSeconds: 0, remainingSeconds: 10 };
    const ids = boardDestinations(LISTINGS, { activeContracts: [held] });
    expect(ids).toEqual([...new Set(ids)].sort());
    expect(ids).toContain(FIRST.destinationSystemId);
  });
});

describe('buildContractCards', () => {
  const trips = tripTable(BOARD, boardDestinations(LISTINGS, BOARD));
  const cards = buildContractCards(BOARD, LISTINGS, trips);

  it('gives every listing its CR/EN, feasibility and status', () => {
    expect(cards).toHaveLength(LISTINGS.length);
    const [card] = cards;
    expect(card.listing).toBe(FIRST);
    expect(card.crPerEnergy).toBe(
      Math.round((FIRST.bidCredits / (card.trip?.energy ?? 1)) * 10) / 10
    );
    expect(card.feasibility.kind).not.toBe('unknown');
    expect(card.onTheWay).toBe(false);
  });

  it('marks a destination already on the plotted route', () => {
    const planned = buildContractCards(
      { ...BOARD, activeRoute: [FIRST.destinationSystemId] },
      LISTINGS,
      trips
    );
    expect(planned[0].onTheWay).toBe(true);
  });

  it('counts units in the hold toward an element order', () => {
    const supply = {
      ...FIRST,
      kind: 'element_supply' as const,
      elementSymbol: 'Fe',
      elementQuantity: 3,
    };
    const need = buildContractCards({ ...BOARD, cargo: { Fe: 1 } }, [supply], trips)[0];
    expect(need.status.label).toMatch(/^Need 2/);
    const have = buildContractCards({ ...BOARD, cargo: { Fe: 3 } }, [supply], trips)[0];
    expect(have.status.label).toBe('In hold ✓');
  });
});

describe('buildActiveTray / buildJobBoard', () => {
  const held = { ...FIRST, acceptedAtElapsedSeconds: 0, remainingSeconds: 9999 };

  it('adds decision data to each accepted contract', () => {
    const state = { ...BOARD, activeContracts: [held] };
    const [item] = buildActiveTray(state, tripTable(state, [held.destinationSystemId]));
    expect(item.decision?.trip?.path.at(-1)).toBe(held.destinationSystemId);
    expect(item.decision?.feasibility.kind).toBe('ok');
  });

  it('builds cards and tray in one call', () => {
    const state = { ...BOARD, activeContracts: [held] };
    const board = buildJobBoard(state, LISTINGS);
    expect(board.cards).toHaveLength(LISTINGS.length);
    expect(board.tray).toHaveLength(1);
  });
});
