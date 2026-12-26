import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { GAME_CONSTANTS } from '@/engine/constants';
import { PROPERTY_RUNS } from '@/test/propertyBudget';
import { formatZoom, fractionToZoom, zoomKeyStep, zoomToFraction } from './mapZoomScale';

const { MIN_MAP_ZOOM, MAX_MAP_ZOOM, MAP_ZOOM_STEP } = GAME_CONSTANTS;

describe('formatZoom', () => {
  it('uses one decimal, then more places so a far-out zoom never reads 0.0x', () => {
    expect(formatZoom(2.54)).toBe('2.5');
    expect(formatZoom(0.1)).toBe('0.1');
    expect(formatZoom(0.05)).toBe('0.05');
    expect(formatZoom(0.0042)).toBe('0.0042');
  });
});

describe('zoomToFraction and fractionToZoom', () => {
  it('put the widest view at 0 and the closest at 1', () => {
    expect(zoomToFraction(MIN_MAP_ZOOM, MIN_MAP_ZOOM)).toBe(0);
    expect(zoomToFraction(MAX_MAP_ZOOM, MIN_MAP_ZOOM)).toBe(1);
    expect(fractionToZoom(0, MIN_MAP_ZOOM)).toBeCloseTo(MIN_MAP_ZOOM, 12);
    expect(fractionToZoom(1, MIN_MAP_ZOOM)).toBeCloseTo(MAX_MAP_ZOOM, 9);
  });

  it('run on a log scale: halfway is the geometric mean', () => {
    expect(fractionToZoom(0.5, 0.01)).toBeCloseTo(Math.sqrt(0.01 * MAX_MAP_ZOOM), 9);
  });

  it('clamp outside the range', () => {
    expect(zoomToFraction(1e-9, MIN_MAP_ZOOM)).toBe(0);
    expect(zoomToFraction(1e9, MIN_MAP_ZOOM)).toBe(1);
    expect(fractionToZoom(-3, MIN_MAP_ZOOM)).toBeCloseTo(MIN_MAP_ZOOM, 12);
    expect(fractionToZoom(3, MIN_MAP_ZOOM)).toBeCloseTo(MAX_MAP_ZOOM, 9);
  });

  it('read an empty range as the widest view', () => {
    expect(zoomToFraction(1, MAX_MAP_ZOOM, MAX_MAP_ZOOM)).toBe(0);
    expect(zoomToFraction(1, 20, MAX_MAP_ZOOM)).toBe(0);
  });

  it('round-trip any zoom, on a vast chart too', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 1e-5, max: MIN_MAP_ZOOM, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (floor, fraction) => {
          const zoom = fractionToZoom(fraction, floor);
          expect(zoomToFraction(zoom, floor)).toBeCloseTo(fraction, 9);
        }
      ),
      { numRuns: PROPERTY_RUNS }
    );
  });
});

describe('zoomKeyStep', () => {
  it('is the slider distance of one zoom step, so a key press zooms by exactly that factor', () => {
    for (const floor of [MIN_MAP_ZOOM, 0.0004]) {
      const zoom = 0.5;
      const next = fractionToZoom(zoomToFraction(zoom, floor) + zoomKeyStep(floor), floor);
      expect(next / zoom).toBeCloseTo(MAP_ZOOM_STEP, 9);
    }
  });

  it('is a whole slide when there is no range to step through', () => {
    expect(zoomKeyStep(MAX_MAP_ZOOM, MAX_MAP_ZOOM)).toBe(1);
  });
});
