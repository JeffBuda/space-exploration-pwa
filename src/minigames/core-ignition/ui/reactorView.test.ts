import { describe, expect, it } from 'vitest';
import { MINIGAME } from '@/engine/constants';
import { REACTOR } from '../constants';
import { CORE_IGNITION_MAX_STEPS, startGauges } from '../sim';
import {
  GAUGE_SPECS,
  bandLabel,
  formatQ,
  formatRemaining,
  formatSeconds,
  gaugePercent,
} from './reactorView';

describe('reactor copy and formats', () => {
  it('formats Q from hundredths and seconds from steps', () => {
    expect(formatQ(180)).toBe('Q 1.80');
    expect(formatQ(0)).toBe('Q 0.00');
    expect(formatSeconds(5 * MINIGAME.STEPS_PER_SECOND)).toBe('5.0s');
  });

  it('counts the window down and never below zero', () => {
    expect(formatRemaining(0)).toBe(`${CORE_IGNITION_MAX_STEPS / MINIGAME.STEPS_PER_SECOND}.0s`);
    expect(formatRemaining(CORE_IGNITION_MAX_STEPS + 100)).toBe('0.0s');
  });

  it('reads a permille band as a percent range and a gauge as a whole percent', () => {
    expect(bandLabel(REACTOR.TEMP_BAND)).toBe('60–85%');
    expect(gaugePercent(startGauges().plasmaTemp)).toBe(44);
    expect(gaugePercent(-5)).toBe(0);
    expect(gaugePercent(2000 * MINIGAME.STEPS_PER_SECOND)).toBe(100);
  });

  it('labels each gauge with its band or its limit', () => {
    expect(GAUGE_SPECS.map((spec) => spec.limit)).toEqual([
      'OPT 60–85%',
      'OPT 55–80%',
      'BREACH 100%',
      'QUENCH 100%',
    ]);
  });
});
