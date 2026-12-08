import { describe, expect, it } from 'vitest';
import { GAME_CONSTANTS } from './constants';
import { SECONDS_PER_ENERGY, timeToFullEnergySeconds } from './energy';

describe('timeToFullEnergySeconds', () => {
  it('is the missing energy divided by the solar regeneration rate per second', () => {
    const state = { currentEnergy: 40, maxEnergy: 100 };
    expect(timeToFullEnergySeconds(state)).toBe(
      60 / (GAME_CONSTANTS.PASSIVE_SOLAR_REGEN_PER_MIN / 60)
    );
  });

  it('is 0 when full and never negative above max', () => {
    expect(timeToFullEnergySeconds({ currentEnergy: 100, maxEnergy: 100 })).toBe(0);
    expect(timeToFullEnergySeconds({ currentEnergy: 130, maxEnergy: 100 })).toBe(0);
  });

  it('counts one energy as SECONDS_PER_ENERGY', () => {
    expect(timeToFullEnergySeconds({ currentEnergy: 99, maxEnergy: 100 })).toBe(SECONDS_PER_ENERGY);
  });
});
