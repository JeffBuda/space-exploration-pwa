import { describe, expect, it } from 'vitest';
import type { ContractListing } from '@/engine/gameStateMachine.types';
import {
  filterContractCards,
  parseContractSort,
  sortContractCards,
  type ContractCardView,
} from './contractSort';

function card(
  id: string,
  over: Partial<ContractCardView> &
    Pick<ContractListing, 'bidCredits'> & {
      limit?: number | null;
    }
): ContractCardView {
  const { bidCredits, limit = 600, ...rest } = over;
  return {
    listing: {
      id,
      kind: 'passenger',
      distanceTier: 'local',
      deadlineBucket: 'session',
      originSystemId: 'sol',
      destinationSystemId: 'a',
      hopCount: 1,
      timeLimitSeconds: limit,
      bidCredits,
      depositCredits: 5,
    },
    trip: null,
    crPerEnergy: null,
    feasibility: { kind: 'unknown' },
    status: { label: '', tone: 'neutral' },
    onTheWay: false,
    ...rest,
  };
}

const ids = (cards: readonly ContractCardView[]) => cards.map((c) => c.listing.id);

describe('sortContractCards', () => {
  const cards = [
    card('a', { bidCredits: 100, crPerEnergy: 5, limit: 3600 }),
    card('b', { bidCredits: 100, crPerEnergy: 9, limit: null }),
    card('c', { bidCredits: 300, crPerEnergy: null, limit: 300, onTheWay: true }),
    card('d', { bidCredits: 200, crPerEnergy: null, limit: 300 }),
  ];

  it('Best CR/EN puts the best ratio first, unknown trips last by reward', () => {
    expect(ids(sortContractCards(cards, 'cr_en'))).toEqual(['b', 'a', 'c', 'd']);
  });

  it('Soonest orders by deadline, untimed last', () => {
    expect(ids(sortContractCards(cards, 'soonest'))).toEqual(['c', 'd', 'a', 'b']);
  });

  it('On the way lists route stops first, then Best CR/EN', () => {
    expect(ids(sortContractCards(cards, 'on_the_way'))).toEqual(['c', 'b', 'a', 'd']);
  });

  it('breaks full ties by id and never mutates its input', () => {
    const tied = [card('z', { bidCredits: 50 }), card('y', { bidCredits: 50 })];
    expect(ids(sortContractCards(tied, 'cr_en'))).toEqual(['y', 'z']);
    expect(ids(tied)).toEqual(['z', 'y']);
  });

  it('On the way filters to route stops only, best CR/EN first within the filter', () => {
    const visible = filterContractCards(cards, 'on_the_way');
    expect(ids(visible)).toEqual(['c']);
    expect(ids(sortContractCards(visible, 'on_the_way'))).toEqual(['c']);
    const twoStops = [
      card('low', { bidCredits: 10, crPerEnergy: 1, onTheWay: true }),
      card('high', { bidCredits: 10, crPerEnergy: 8, onTheWay: true }),
      card('best-but-off-route', { bidCredits: 999, crPerEnergy: 99 }),
    ];
    expect(
      ids(sortContractCards(filterContractCards(twoStops, 'on_the_way'), 'on_the_way'))
    ).toEqual(['high', 'low']);
  });

  it('the other sort keys never filter, and an empty board stays empty', () => {
    expect(ids(filterContractCards(cards, 'cr_en'))).toEqual(ids(cards));
    expect(ids(filterContractCards(cards, 'soonest'))).toEqual(ids(cards));
    expect(filterContractCards([], 'on_the_way')).toEqual([]);
    expect(filterContractCards([card('x', { bidCredits: 1 })], 'on_the_way')).toEqual([]);
  });

  it('parses a pill value, defaulting to Best CR/EN', () => {
    expect(parseContractSort('soonest')).toBe('soonest');
    expect(parseContractSort('')).toBe('cr_en');
  });
});
