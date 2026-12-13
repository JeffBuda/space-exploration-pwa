import { describe, expect, it } from 'vitest';
import { jammerConfigFor } from '../config';
import { jammerSummaryLines, scopeShapeOf, waveToHz } from './jammerView';

describe('waveToHz', () => {
  it('shows the frequency in Hz and keeps the amplitude as a percent', () => {
    expect(waveToHz({ frequencyTenths: 32, amplitudePercent: 60 })).toEqual({
      frequencyHz: 3.2,
      amplitudePercent: 60,
    });
  });
});

describe('jammerSummaryLines', () => {
  const config = jammerConfigFor('summary-check');
  const won = { kind: 'SIGNAL_JAMMER' as const, context: '', won: true, finalMode: 'JAMMED' };
  const lost = { kind: 'SIGNAL_JAMMER' as const, context: '', won: false, finalMode: 'TIMED_OUT' };

  it('reports each axis lock of the played tuning', () => {
    const lines = jammerSummaryLines(
      won,
      { ...config.wave, engaged: true },
      config,
      'Lose 1 × Gold'
    );
    expect(lines).toEqual(['Carrier locks: frequency locked, amplitude locked.']);
  });

  it('adds the toll only on a real loss with a stakes line', () => {
    const finalState = { frequencyTenths: 10, amplitudePercent: 10, engaged: true };
    expect(jammerSummaryLines(lost, finalState, config, 'Lose 1 × Gold')).toEqual([
      expect.stringMatching(/Carrier locks:/),
      'Toll taken: Lose 1 × Gold.',
    ]);
    expect(jammerSummaryLines(lost, finalState, config, '')).toHaveLength(1);
    expect(
      jammerSummaryLines({ ...lost, practice: true }, finalState, config, 'Lose 1 × Gold')
    ).toHaveLength(1);
    expect(jammerSummaryLines(lost, undefined, config, 'Lose 1 × Gold')).toEqual([
      'Toll taken: Lose 1 × Gold.',
    ]);
    expect(jammerSummaryLines(won, { frequencyTenths: 'x' }, config, '')).toEqual([]);
    expect(jammerSummaryLines(won, null, config, '')).toEqual([]);
    expect(jammerSummaryLines(won, {}, config, '')).toEqual([]);
    expect(jammerSummaryLines(won, { frequencyTenths: 10 }, config, '')).toEqual([]);
    expect(
      jammerSummaryLines(won, { frequencyTenths: 10, amplitudePercent: 50 }, config, '')
    ).toEqual([]);
    expect(
      jammerSummaryLines(
        won,
        { frequencyTenths: 'x', amplitudePercent: 50, engaged: true },
        config,
        ''
      )
    ).toEqual([]);
    expect(
      jammerSummaryLines(
        won,
        { frequencyTenths: 10, amplitudePercent: 'x', engaged: true },
        config,
        ''
      )
    ).toEqual([]);
    expect(
      jammerSummaryLines(
        won,
        { frequencyTenths: 10, amplitudePercent: 50, engaged: 'yes' },
        config,
        ''
      )
    ).toEqual([]);
  });
});

describe('scopeShapeOf', () => {
  it('draws frequency as cycles across the scope and amplitude as the height', () => {
    expect(scopeShapeOf({ frequencyHz: 3, amplitudePercent: 60 })).toEqual({
      cycles: 3,
      periodMs: 1000 / 3,
      amplitude: 0.6,
    });
  });

  it('drifts every wave at the same speed, so only frequency changes the wavelength', () => {
    // The pattern is sin(2π·(cycles·x − t/periodMs)): its drift is one scope width per 1000 ms.
    const driftPerMs = ({ cycles, periodMs }: { cycles: number; periodMs: number }) =>
      1 / (cycles * periodMs);
    const slow = scopeShapeOf({ frequencyHz: 1, amplitudePercent: 50 });
    const fast = scopeShapeOf({ frequencyHz: 6, amplitudePercent: 50 });
    expect(driftPerMs(slow)).toBeCloseTo(1 / 1000);
    expect(driftPerMs(fast)).toBeCloseTo(1 / 1000);
  });

  it('draws no height for a flat jammer, whatever its settings', () => {
    expect(scopeShapeOf({ frequencyHz: 4, amplitudePercent: 80 }, false).amplitude).toBe(0);
  });
});
