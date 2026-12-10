import { describe, expect, it } from 'vitest';
import { MINIGAME } from '@/engine/constants';
import { CORE_IGNITION_MAX_STEPS, startGauges } from '../sim';
import type { Gauges } from '../types';
import { gaugeTone, isWindowLow, reactorStatus, torusPalette } from './reactorTone';

const UNITS = MINIGAME.STEPS_PER_SECOND;

function gaugesPermille(temp: number, density: number, pressure: number, coil: number): Gauges {
  return {
    plasmaTemp: temp * UNITS,
    fuelDensity: density * UNITS,
    wallPressure: pressure * UNITS,
    coilHeat: coil * UNITS,
  };
}

const LOCKED = gaugesPermille(720, 650, 300, 200);

describe('gaugeTone', () => {
  it('is ok inside a band and caution outside it', () => {
    const band = { kind: 'band', min: 60, max: 85 } as const;
    expect(gaugeTone(band, 70)).toBe('success');
    expect(gaugeTone(band, 44)).toBe('caution');
    expect(gaugeTone(band, 90)).toBe('caution');
  });

  it('climbs from ok to caution to danger against a limit', () => {
    const limit = { kind: 'limit', caution: 70, danger: 90 } as const;
    expect(gaugeTone(limit, 50)).toBe('success');
    expect(gaugeTone(limit, 75)).toBe('caution');
    expect(gaugeTone(limit, 95)).toBe('danger');
  });
});

describe('reactorStatus', () => {
  it('names how an ended run finished', () => {
    expect(reactorStatus('WON', LOCKED)).toEqual({ label: 'IGNITION LOCKED', tone: 'success' });
    expect(reactorStatus('BREACH', LOCKED).tone).toBe('danger');
    expect(reactorStatus('QUENCH', LOCKED).label).toBe('QUENCH');
    expect(reactorStatus('TIMED_OUT', LOCKED)).toEqual({ label: 'WINDOW CLOSED', tone: 'neutral' });
  });

  it('reads a live run from its yield and its strain', () => {
    expect(reactorStatus('PLAYING', startGauges())).toEqual({
      label: 'SUB-CRITICAL',
      tone: 'neutral',
    });
    expect(reactorStatus('PLAYING', LOCKED)).toEqual({ label: 'NET-POSITIVE', tone: 'success' });
    expect(reactorStatus('PLAYING', gaugesPermille(300, 650, 800, 200))).toEqual({
      label: 'UNSTABLE',
      tone: 'caution',
    });
    expect(reactorStatus('PLAYING', gaugesPermille(300, 650, 950, 200))).toEqual({
      label: 'OVERLOAD',
      tone: 'danger',
    });
  });
});

describe('isWindowLow', () => {
  it('turns on in the last five seconds', () => {
    expect(isWindowLow(0)).toBe(false);
    expect(isWindowLow(CORE_IGNITION_MAX_STEPS - 5 * UNITS)).toBe(true);
  });
});

describe('torusPalette', () => {
  it('follows the status and glows violet while the reactor is live', () => {
    expect(torusPalette('neutral')).toEqual({
      plasma: 'hsl(var(--primary))',
      corona: 'hsl(var(--accent))',
    });
    expect(torusPalette('success').corona).toBe('hsl(var(--color-success))');
    expect(torusPalette('danger')).toEqual({
      plasma: 'hsl(var(--color-danger))',
      corona: 'hsl(var(--color-danger))',
    });
  });
});
