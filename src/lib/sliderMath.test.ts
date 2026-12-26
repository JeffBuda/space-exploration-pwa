import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { PROPERTY_RUNS } from '@/test/propertyBudget';
import { fractionAtPointer, fractionOf, valueAfterKey, valueAtFraction } from './sliderMath';

const RANGE = { min: 10, max: 20, step: 1 };

describe('fractionOf and valueAtFraction', () => {
  it('place a value between the ends and clamp outside them', () => {
    expect(fractionOf(15, 10, 20)).toBe(0.5);
    expect(fractionOf(5, 10, 20)).toBe(0);
    expect(fractionOf(99, 10, 20)).toBe(1);
    expect(valueAtFraction(0.25, 10, 20)).toBe(12.5);
    expect(valueAtFraction(-1, 10, 20)).toBe(10);
    expect(valueAtFraction(2, 10, 20)).toBe(20);
  });

  it('read an empty range as its start', () => {
    expect(fractionOf(3, 7, 7)).toBe(0);
    expect(fractionOf(3, 9, 7)).toBe(0);
  });

  it('round-trip any value inside the range', () => {
    fc.assert(
      fc.property(fc.double({ min: 10, max: 20, noNaN: true }), (value) => {
        expect(valueAtFraction(fractionOf(value, 10, 20), 10, 20)).toBeCloseTo(value, 9);
      }),
      { numRuns: PROPERTY_RUNS }
    );
  });
});

describe('fractionAtPointer', () => {
  const track = { top: 100, height: 228 };
  const inset = 14;

  it('is 1 with the pointer at the top stop and 0 at the bottom stop', () => {
    expect(fractionAtPointer(track.top + inset, track, inset)).toBe(1);
    expect(fractionAtPointer(track.top + track.height - inset, track, inset)).toBe(0);
  });

  it('is halfway at the middle and clamps past either end', () => {
    expect(fractionAtPointer(track.top + track.height / 2, track, inset)).toBeCloseTo(0.5, 9);
    expect(fractionAtPointer(track.top - 50, track, inset)).toBe(1);
    expect(fractionAtPointer(track.top + track.height + 50, track, inset)).toBe(0);
  });

  it('is 0 on a track too short for its thumb', () => {
    expect(fractionAtPointer(10, { top: 0, height: 20 }, inset)).toBe(0);
  });
});

describe('valueAfterKey', () => {
  it('steps with the arrow keys, up and right raising the value', () => {
    expect(valueAfterKey('ArrowUp', 15, RANGE)).toBe(16);
    expect(valueAfterKey('ArrowRight', 15, RANGE)).toBe(16);
    expect(valueAfterKey('ArrowDown', 15, RANGE)).toBe(14);
    expect(valueAfterKey('ArrowLeft', 15, RANGE)).toBe(14);
  });

  it('moves ten steps with Page Up and Page Down, and never leaves the range', () => {
    expect(valueAfterKey('PageUp', 12, RANGE)).toBe(20);
    expect(valueAfterKey('PageDown', 18, RANGE)).toBe(10);
    expect(valueAfterKey('ArrowUp', 20, RANGE)).toBe(20);
    expect(valueAfterKey('ArrowDown', 10, RANGE)).toBe(10);
  });

  it('jumps to the ends with Home and End', () => {
    expect(valueAfterKey('Home', 15, RANGE)).toBe(10);
    expect(valueAfterKey('End', 15, RANGE)).toBe(20);
  });

  it('ignores every other key', () => {
    expect(valueAfterKey('a', 15, RANGE)).toBeNull();
    expect(valueAfterKey('Enter', 15, RANGE)).toBeNull();
  });
});
