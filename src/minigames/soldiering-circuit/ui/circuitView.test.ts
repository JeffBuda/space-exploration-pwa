import { describe, expect, it } from 'vitest';
import { outcomeLine, percentOfWindowLeft, secondsLeft } from './circuitView';

describe('Soldiering screen readings', () => {
  it('shows no verdict while the route is open', () => {
    expect(outcomeLine('ROUTING')).toBeNull();
  });

  it('counts the window down in whole seconds and percent', () => {
    const config = { windowSteps: 600 };
    expect(secondsLeft(config, 0)).toBe(10);
    expect(secondsLeft(config, 599)).toBe(1);
    expect(secondsLeft(config, 600)).toBe(0);
    expect(percentOfWindowLeft(config, 150)).toBe(75);
  });
});
