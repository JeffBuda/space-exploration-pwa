import { describe, expect, it } from 'vitest';
import type { ActiveContract, ContractListing } from '@/engine/gameStateMachine.types';
import type { TripEstimate } from '@/lib/contractTrip';
import {
  activeDecision,
  activeStatus,
  assessFeasibility,
  crPerEnergy,
  crPerEnergyLabel,
  dueInLabel,
  feasibilityLine,
  listingStatus,
  plainTags,
} from './contractDecision';

const TRIP: TripEstimate = { path: ['sol', 'a'], energy: 8, seconds: 1200, lightYears: 3.5 };

const SUPPLY: ContractListing = {
  id: 'job-1',
  kind: 'element_supply',
  distanceTier: 'mid_range',
  deadlineBucket: 'session',
  elementSymbol: 'K',
  elementQuantity: 3,
  originSystemId: 'sol',
  destinationSystemId: 'a',
  hopCount: 3,
  timeLimitSeconds: 7200,
  bidCredits: 100,
  depositCredits: 10,
};
const PASSENGER: ContractListing = {
  ...SUPPLY,
  kind: 'passenger',
  passengerName: 'Ann Lee',
  elementSymbol: undefined,
  elementQuantity: undefined,
  distanceTier: 'epic',
  timeLimitSeconds: null,
};

describe('crPerEnergy', () => {
  it('divides reward by trip energy to one decimal', () => {
    expect(crPerEnergy(100, TRIP)).toBe(12.5);
    expect(crPerEnergyLabel(12.5)).toBe('12.5 CR/EN');
  });
  it('is null without a trip or with a free trip', () => {
    expect(crPerEnergy(100, null)).toBeNull();
    expect(crPerEnergy(100, { ...TRIP, energy: 0 })).toBeNull();
    expect(crPerEnergyLabel(null)).toBe('— CR/EN');
  });
});

describe('feasibility', () => {
  it('is ok with spare time when the trip fits', () => {
    expect(assessFeasibility(TRIP, 1500)).toEqual({ kind: 'ok', spareSeconds: 300 });
    expect(assessFeasibility(TRIP, 1200)).toEqual({ kind: 'ok', spareSeconds: 0 });
  });
  it('is late when the trip outlasts the deadline', () => {
    expect(assessFeasibility(TRIP, 1000)).toEqual({ kind: 'late', shortSeconds: 200 });
  });
  it('always fits without a deadline, and is unknown without a route', () => {
    expect(assessFeasibility(TRIP, null)).toEqual({ kind: 'ok', spareSeconds: null });
    expect(assessFeasibility(null, 500)).toEqual({ kind: 'unknown' });
  });
  it('words each outcome', () => {
    expect(feasibilityLine({ kind: 'ok', spareSeconds: 300 }, TRIP)).toBe('20m trip · 5m spare');
    expect(feasibilityLine({ kind: 'ok', spareSeconds: null }, TRIP)).toBe(
      '20m trip · no deadline'
    );
    expect(feasibilityLine({ kind: 'late', shortSeconds: 200 }, TRIP)).toBe(
      '20m trip · 3m 20s too slow'
    );
    expect(feasibilityLine({ kind: 'unknown' }, null)).toBe('Route not charted yet');
  });
});

describe('status chips', () => {
  it('says what an offer asks of the hold', () => {
    expect(listingStatus(SUPPLY, 3, true)).toEqual({ label: 'In hold ✓', tone: 'success' });
    expect(listingStatus(SUPPLY, 1, true)).toEqual({ label: 'Need 2 · buy here', tone: 'caution' });
    expect(listingStatus(SUPPLY, 1, false)).toEqual({ label: 'Need 2', tone: 'caution' });
    expect(listingStatus(PASSENGER, 0, false).tone).toBe('neutral');
  });
  it('says what an accepted contract needs', () => {
    const held = (c: ContractListing): ActiveContract => ({
      ...c,
      acceptedAtElapsedSeconds: 0,
      remainingSeconds: 600,
    });
    expect(activeStatus(held(SUPPLY), 0, true).label).toBe('Ready');
    expect(activeStatus(held(PASSENGER), 0, false).label).toBe('On board');
    expect(activeStatus(held(SUPPLY), 3, false).label).toBe('In hold ✓');
    expect(activeStatus(held(SUPPLY), 1, false).label).toBe('Need 2');
  });
});

describe('plain tags', () => {
  it('replaces tier jargon with distance, due time and what to carry', () => {
    expect(plainTags(SUPPLY, TRIP)).toEqual(['Long trip · 3.5 LY', 'Due in 2 h', 'Deliver 3 K']);
    expect(plainTags(PASSENGER, null)).toEqual(['Far haul · 3 hops', 'No deadline', 'Passenger']);
  });
  it('rounds the due time up to a whole unit', () => {
    expect(dueInLabel(1200)).toBe('Due in 20 min');
    expect(dueInLabel(61)).toBe('Due in 2 min');
    expect(dueInLabel(3 * 86400)).toBe('Due in 3 d');
    expect(dueInLabel(0)).toBe('No deadline');
  });
});

describe('activeDecision', () => {
  const held: ActiveContract = { ...SUPPLY, acceptedAtElapsedSeconds: 0, remainingSeconds: 1800 };
  it('reports the share of the deadline left, clamped to 0-100', () => {
    expect(activeDecision(held, 3, false, TRIP).timeLeftPercent).toBe(25);
    expect(activeDecision({ ...held, remainingSeconds: -5 }, 3, false, TRIP).timeLeftPercent).toBe(
      0
    );
    expect(
      activeDecision({ ...held, remainingSeconds: 99999 }, 3, false, TRIP).timeLeftPercent
    ).toBe(100);
  });
  it('has no meter without a deadline and judges the trip against the time left', () => {
    const untimed = { ...held, timeLimitSeconds: null, remainingSeconds: null };
    expect(activeDecision(untimed, 0, false, null).timeLeftPercent).toBeNull();
    expect(activeDecision(held, 0, false, TRIP).feasibility).toEqual({
      kind: 'ok',
      spareSeconds: 600,
    });
  });
});
