import { describe, expect, it } from 'vitest';
import type { ContractListing } from '@/engine/gameStateMachine.types';
import { parseContractSort, sortContractCards, type ContractCardView } from './contractSort';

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

  it('parses a pill value, defaulting to Best CR/EN', () => {
    expect(parseContractSort('soonest')).toBe('soonest');
    expect(parseContractSort('')).toBe('cr_en');
  });
});
