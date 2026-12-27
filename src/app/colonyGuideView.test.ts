import { describe, expect, it } from 'vitest';
import { createInitialGameState } from '@/engine/gameStateMachine';
import { colonyPayoutAtTier } from '@/engine/colony';
import { colonyGuideTiers } from './colonyGuideView';

describe('colonyGuideTiers', () => {
  const state = createInitialGameState('colony-guide-seed');
  const tiers = colonyGuideTiers(state);

  it('spells out the first five tiers, in order', () => {
    expect(tiers.map((row) => row.tier)).toEqual([1, 2, 3, 4, 5]);
  });

  it('doubles the build time each tier, starting from ten minutes', () => {
    expect(tiers.map((row) => row.buildSeconds)).toEqual([600, 1200, 2400, 4800, 9600]);
  });

  it('prices each tier with the engine’s hourly payout at today’s average element price', () => {
    for (const row of tiers) {
      expect(row.hourlyPayoutCr).toBe(colonyPayoutAtTier(state, row.tier));
    }
    expect(tiers[4]?.hourlyPayoutCr ?? 0).toBeGreaterThan(tiers[0]?.hourlyPayoutCr ?? 0);
  });
});
