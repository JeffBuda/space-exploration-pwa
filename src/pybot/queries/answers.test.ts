import { describe, expect, it } from 'vitest';
import type { ObservedPrice } from '@/playkit/types';
import { NONE, boolValue, floatValue, intValue, strValue, tupleValue } from '../vm/values';
import type { KnownLane, KnownMap, KnownSystem } from './knownMap';
import { answerQuery, type QueryWorld } from './answers';

/**
 * Charter S3-3, the seven native queries (API.md section 3): each answer matches the rule the API states, on hand-worked
 * worlds. Oracle (L1): the expected values are worked out by hand from the lane costs. Hostile: an unknown or
 * prototype-key id answers exactly like a system that does not exist, a symbol the port does not trade is not a
 * price, and a query outside a market has no price at all.
 *
 * Names: `A` to `D` are revealed systems. `A`, `C` and `D` have a spaceport. `Z` is a revealed system with no lane.
 * Lanes: A-B (2 energy, 120 s), B-C (3, 180), A-C (9, 60), C-D (1, 60).
 */

const system = (id: string, hasSpaceport = false): KnownSystem => ({ id, hasSpaceport });
const lane = (
  id: string,
  sourceId: string,
  targetId: string,
  energyCost: number,
  durationSeconds: number
): KnownLane => ({ id, sourceId, targetId, energyCost, durationSeconds });
const price = (symbol: string, bid: number): ObservedPrice => ({
  symbol,
  atomicNumber: 26,
  bid,
  ask: bid + 5,
});

const MAP: KnownMap = {
  systems: [system('A', true), system('B'), system('C', true), system('D', true), system('Z')],
  lanes: [
    lane('ab', 'A', 'B', 2, 120),
    lane('bc', 'B', 'C', 3, 180),
    lane('ac', 'A', 'C', 9, 60),
    lane('cd', 'C', 'D', 1, 60),
  ],
};

function worldAt(here: string, overrides: Partial<QueryWorld> = {}): QueryWorld {
  return { map: MAP, here, cargo: {}, quotes: [], ...overrides };
}

const ask = (world: QueryWorld, name: string, args: readonly string[] = []) =>
  answerQuery(world, name, args);

describe('charter S3-3: route_cost, route_seconds, reachable and energy_for', () => {
  it('gives the cheapest route as a (energy, seconds) pair of floats', () => {
    expect(ask(worldAt('A'), 'route_cost', ['C'])).toEqual(
      tupleValue([floatValue(5), floatValue(300)])
    );
  });

  it('adds up the legs of the route to a farther system', () => {
    expect(ask(worldAt('A'), 'route_cost', ['D'])).toEqual(
      tupleValue([floatValue(6), floatValue(360)])
    );
  });

  it('costs nothing to stay where the ship is', () => {
    expect(ask(worldAt('A'), 'route_cost', ['A'])).toEqual(
      tupleValue([floatValue(0), floatValue(0)])
    );
  });

  it('answers route_seconds with the seconds of that same route', () => {
    expect(ask(worldAt('A'), 'route_seconds', ['C'])).toEqual(floatValue(300));
  });

  it('answers energy_for with the energy of that same route', () => {
    expect(ask(worldAt('A'), 'energy_for', ['C'])).toEqual(floatValue(5));
  });

  it('answers reachable with True for a system a lane path reaches', () => {
    expect(ask(worldAt('A'), 'reachable', ['D'])).toEqual(boolValue(true));
  });

  it('answers None and False for a revealed system no lane reaches', () => {
    expect(ask(worldAt('A'), 'route_cost', ['Z'])).toBe(NONE);
    expect(ask(worldAt('A'), 'route_seconds', ['Z'])).toBe(NONE);
    expect(ask(worldAt('A'), 'energy_for', ['Z'])).toBe(NONE);
    expect(ask(worldAt('A'), 'reachable', ['Z'])).toEqual(boolValue(false));
  });

  it('gives the same answers for a hidden id and a nonexistent one', () => {
    const hidden = worldAt('A', { map: { systems: [system('A')], lanes: [] } });
    expect(ask(hidden, 'route_cost', ['B'])).toEqual(ask(hidden, 'route_cost', ['NOPE']));
    expect(ask(hidden, 'reachable', ['B'])).toEqual(ask(hidden, 'reachable', ['NOPE']));
  });

  it('treats a prototype key as an unknown system, never as an inherited value', () => {
    expect(ask(worldAt('A'), 'route_cost', ['constructor'])).toBe(NONE);
    expect(ask(worldAt('A'), 'reachable', ['__proto__'])).toEqual(boolValue(false));
  });
});

describe('charter S3-3: nearest_port', () => {
  it('gives the revealed spaceport with the least energy from here', () => {
    expect(ask(worldAt('B'), 'nearest_port')).toEqual(strValue('A'));
  });

  it('counts the system the ship is in as nearest when it has a spaceport', () => {
    expect(ask(worldAt('C'), 'nearest_port')).toEqual(strValue('C'));
  });

  it('answers None when no spaceport is reachable', () => {
    const noPorts: QueryWorld = {
      ...worldAt('Z'),
      map: { systems: [system('Z'), system('Q', false)], lanes: [] },
    };
    expect(ask(noPorts, 'nearest_port')).toBe(NONE);
  });

  it('breaks an energy tie by the fewer seconds, then by the smaller id', () => {
    const tied: QueryWorld = {
      map: {
        systems: [system('H'), system('P1', true), system('P2', true), system('P0', true)],
        lanes: [
          lane('h-p1', 'H', 'P1', 4, 300),
          lane('h-p2', 'H', 'P2', 4, 120),
          lane('h-p0', 'H', 'P0', 4, 120),
        ],
      },
      here: 'H',
      cargo: {},
      quotes: [],
    };
    expect(ask(tied, 'nearest_port')).toEqual(strValue('P0'));
  });
});

describe('charter S3-3: best_sell and cargo_value read the port the ship is in', () => {
  const market = [price('Fe', 12), price('Au', 40)];

  it('gives the port and the bid for a symbol the port trades', () => {
    expect(ask(worldAt('C', { quotes: market }), 'best_sell', ['Fe'])).toEqual(
      tupleValue([strValue('C'), intValue(12)])
    );
  });

  it('answers None for a symbol the port does not trade', () => {
    expect(ask(worldAt('C', { quotes: market }), 'best_sell', ['Xe'])).toBe(NONE);
  });

  it('answers None outside a market, since no price is in view', () => {
    expect(ask(worldAt('C'), 'best_sell', ['Fe'])).toBe(NONE);
  });

  it('values the hold at the bids here, adding nothing for a symbol the port does not trade', () => {
    const hold = worldAt('C', { quotes: market, cargo: { Fe: 3, Xe: 9 } });
    expect(ask(hold, 'cargo_value')).toEqual(intValue(36));
  });

  it('values an empty hold at zero', () => {
    expect(ask(worldAt('C', { quotes: market, cargo: { Fe: 0 } }), 'cargo_value')).toEqual(
      intValue(0)
    );
  });

  it('values the hold at zero outside a market, where nothing can be sold', () => {
    expect(ask(worldAt('C', { cargo: { Fe: 3 } }), 'cargo_value')).toEqual(intValue(0));
  });
});

describe('pirate-safe route queries and transit_expense', () => {
  const piratedWorld: QueryWorld = {
    map: {
      systems: [system('A'), system('B'), system('C'), system('D')],
      lanes: [
        { ...lane('a-b', 'A', 'B', 2, 120), pirated: true },
        { ...lane('a-c', 'A', 'C', 4, 240), pirated: false },
        { ...lane('c-b', 'C', 'B', 3, 180), pirated: false },
        { ...lane('b-d', 'B', 'D', 2, 120), pirated: true },
      ],
    },
    here: 'A',
    cargo: {},
    quotes: [],
  };

  it('detours around known pirated lanes via safe_next_hop, safe_energy_for, and safe_route_seconds', () => {
    expect(ask(piratedWorld, 'next_hop', ['B'])).toEqual(strValue('B'));
    expect(ask(piratedWorld, 'safe_next_hop', ['B'])).toEqual(strValue('C'));
    expect(ask(piratedWorld, 'safe_energy_for', ['B'])).toEqual(floatValue(7));
    expect(ask(piratedWorld, 'safe_route_seconds', ['B'])).toEqual(floatValue(420));
    expect(ask(piratedWorld, 'safe_reachable', ['B'])).toEqual(boolValue(true));
  });

  it('treats targets reachable only through pirated lanes as unreachable for safe queries', () => {
    expect(ask(piratedWorld, 'reachable', ['D'])).toEqual(boolValue(true));
    expect(ask(piratedWorld, 'safe_reachable', ['D'])).toEqual(boolValue(false));
    expect(ask(piratedWorld, 'safe_next_hop', ['D'])).toBe(NONE);
    expect(ask(piratedWorld, 'safe_energy_for', ['D'])).toBe(NONE);
    expect(ask(piratedWorld, 'safe_route_seconds', ['D'])).toBe(NONE);
  });

  it('computes transit_expense in whole credits (0 for staying here, >= 1 for positive hops, None if unreachable)', () => {
    expect(ask(piratedWorld, 'transit_expense', ['A'])).toEqual(intValue(0));
    const expense = ask(piratedWorld, 'transit_expense', ['C']);
    expect(expense.type).toBe('int');
    if (expense.type === 'int') expect(expense.value).toBeGreaterThanOrEqual(1);
    expect(ask(piratedWorld, 'transit_expense', ['UNKNOWN'])).toBe(NONE);
  });
});
