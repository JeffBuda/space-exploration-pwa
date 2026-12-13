import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { getAvailableContractsForPort } from '@/engine/contractEngine';
import type { GameState, ContractListing } from '@/engine/gameStateMachine.types';
import { SAVED_COURSE_SLOT_ID } from '@/engine/constants';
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

function listingTo(
  id: string,
  destinationSystemId: string,
  kind: ContractListing['kind'] = 'passenger'
): ContractListing {
  return {
    ...FIRST,
    id,
    kind,
    destinationSystemId,
    ...(kind === 'element_supply' ? { elementSymbol: 'Fe', elementQuantity: 2 } : {}),
  };
}

const onTheWayById = (state: GameState, listings: readonly ContractListing[]) =>
  Object.fromEntries(
    buildContractCards(state, listings, tripTable(state, boardDestinations(listings, state))).map(
      (c) => [c.listing.id, c.onTheWay]
    )
  );

describe('on-the-way stops: plotted route, saved course, leg in flight', () => {
  const listings = [
    listingTo('to-first', 'stop-one'),
    listingTo('to-final', 'stop-two', 'element_supply'),
    listingTo('to-off-route', 'off-route'),
    listingTo('to-here', 'sol'),
  ];

  it('marks nothing on the way with no plotted route, no saved course and no hop', () => {
    expect(onTheWayById(BOARD, listings)).toEqual({
      'to-first': false,
      'to-final': false,
      'to-off-route': false,
      'to-here': false,
    });
  });

  it('marks every plotted stop — first, intermediate and final — for both contract kinds', () => {
    const state = { ...BOARD, activeRoute: ['stop-one', 'stop-two', 'off-route'] };
    expect(onTheWayById(state, listings)).toEqual({
      'to-first': true,
      'to-final': true,
      'to-off-route': true,
      'to-here': false,
    });
  });

  it('marks only the plotted legs actually in the route, and survives a loop back', () => {
    const oneLeg = { ...BOARD, activeRoute: ['stop-two'] };
    expect(onTheWayById(oneLeg, listings)['to-final']).toBe(true);
    expect(onTheWayById(oneLeg, listings)['to-first']).toBe(false);
    const loop = { ...BOARD, activeRoute: ['stop-one', 'stop-two', 'stop-one'] };
    expect(onTheWayById(loop, listings)).toMatchObject({ 'to-first': true, 'to-final': true });
  });

  it('marks the leg in flight even when the plotted route behind it is empty', () => {
    const state: GameState = {
      ...BOARD,
      activeRoute: [],
      activeHop: {
        fromNodeId: 'sol',
        toNodeId: 'stop-two',
        remainingSeconds: 30,
        totalSeconds: 100,
        energyCost: 2,
      },
    };
    expect(onTheWayById(state, listings)).toMatchObject({
      'to-first': false,
      'to-final': true,
      'to-off-route': false,
    });
  });

  it('a saved course alone (nothing plotted) still marks its stops', () => {
    const dest = FIRST.destinationSystemId;
    const state: GameState = {
      ...BOARD,
      activeRoute: [],
      routeSlots: { [SAVED_COURSE_SLOT_ID]: [dest] },
    };
    expect(
      onTheWayById(state, [listingTo('saved', dest), listingTo('other', 'off-route')])
    ).toEqual({
      saved: true,
      other: false,
    });
  });

  it('unions the plotted route and a loadable saved course', () => {
    const dest = FIRST.destinationSystemId;
    const state: GameState = {
      ...BOARD,
      activeRoute: ['stop-one'],
      routeSlots: { [SAVED_COURSE_SLOT_ID]: [dest] },
    };
    const result = onTheWayById(state, [
      listingTo('plotted', 'stop-one'),
      listingTo('saved', dest),
      listingTo('neither', 'off-route'),
    ]);
    expect(result).toEqual({ plotted: true, saved: true, neither: false });
  });

  it('ignores a saved course that no longer loads from here (stale or broken chain)', () => {
    const dest = FIRST.destinationSystemId;
    const stale: GameState = {
      ...BOARD,
      activeRoute: [],
      routeSlots: { [SAVED_COURSE_SLOT_ID]: ['nowhere', dest] },
    };
    expect(onTheWayById(stale, [listingTo('saved', dest)]).saved).toBe(false);
    const broken: GameState = {
      ...BOARD,
      activeRoute: [],
      routeSlots: { [SAVED_COURSE_SLOT_ID]: [dest, 'nowhere'] },
    };
    expect(onTheWayById(broken, [listingTo('saved', dest)]).saved).toBe(false);
  });

  it('marks intermediate and final stops of a real multi-leg saved course in a charted sector', () => {
    const late: GameState = {
      ...WORLD,
      gamePhase: 'SPACEPORT_JOB_BOARD',
      revealedNodeIds: Object.keys(WORLD.universeNodes),
      scannedSystemIds: Object.keys(WORLD.universeNodes),
    };
    const lateListings = getAvailableContractsForPort(late, 'sol');
    const trips = tripTable(late, boardDestinations(lateListings, late));
    const longest = lateListings
      .map((l) => trips[l.destinationSystemId]?.path ?? [])
      .sort((a, b) => b.length - a.length)[0];
    expect(longest.length).toBeGreaterThanOrEqual(3);
    const stops = longest.slice(1);
    const state: GameState = {
      ...late,
      activeRoute: [],
      routeSlots: { [SAVED_COURSE_SLOT_ID]: stops },
    };
    const probes = [
      listingTo('intermediate', stops[0]),
      listingTo('penultimate', stops.at(-2) ?? stops[0]),
      listingTo('final', stops.at(-1) ?? stops[0], 'element_supply'),
      listingTo('off-course', 'nowhere'),
      listingTo('home', 'sol'),
    ];
    expect(onTheWayById(state, probes)).toEqual({
      intermediate: true,
      penultimate: true,
      final: true,
      'off-course': false,
      home: false,
    });
  });

  it('still recognises the saved course reversed when moored at its destination', () => {
    const charted: GameState = {
      ...WORLD,
      gamePhase: 'SPACEPORT_JOB_BOARD',
      revealedNodeIds: Object.keys(WORLD.universeNodes),
      scannedSystemIds: Object.keys(WORLD.universeNodes),
    };
    const listings = getAvailableContractsForPort(charted, 'sol');
    const trips = tripTable(charted, boardDestinations(listings, charted));
    const path = listings
      .map((l) => trips[l.destinationSystemId]?.path ?? [])
      .sort((a, b) => b.length - a.length)[0];
    const stops = path.slice(1);
    const state: GameState = {
      ...charted,
      currentLocationId: stops.at(-1) ?? 'sol',
      activeRoute: [],
      routeSlots: { [SAVED_COURSE_SLOT_ID]: stops },
    };
    expect(
      onTheWayById(state, [listingTo('back', stops[0]), listingTo('away', 'nowhere')])
    ).toEqual({ back: true, away: false });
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
