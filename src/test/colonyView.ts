import type { ColonyEstablishingView } from '@/engine/colony.types';

/** A build under way at the first tier's start; override the fields a test cares about. */
export function establishingView(
  overrides: Partial<ColonyEstablishingView> = {}
): ColonyEstablishingView {
  return {
    kind: 'establishing',
    tier: 0,
    progressPct: 0,
    secondsToNext: 600,
    finishable: false,
    hourlyPayoutCr: 0,
    nextTier: 1,
    nextHourlyPayoutCr: 16,
    ...overrides,
  };
}
