import { describe, expect, it } from 'vitest';
import { ASSIST_THRESHOLD_PARAM_ID } from './minigame.types';
import { assistThresholdOf, assistThresholdSpec, resolveParams, type ParamSpec } from './params';

const SPECS: readonly ParamSpec[] = [
  { id: 'gravity', label: 'Gravity', unit: '%', min: 50, max: 200, default: 100, effect: 'e' },
  { id: 'fuel', label: 'Fuel', unit: '%', min: 10, max: 20, default: 15, effect: 'e' },
];

describe('resolveParams', () => {
  it('gives every default when nothing is overridden', () => {
    expect(resolveParams(SPECS)).toEqual({ gravity: 100, fuel: 15 });
    expect(resolveParams(SPECS, {})).toEqual({ gravity: 100, fuel: 15 });
  });

  it('rounds and clamps an override into its range', () => {
    expect(resolveParams(SPECS, { gravity: 120.4, fuel: 99 })).toEqual({ gravity: 120, fuel: 20 });
    expect(resolveParams(SPECS, { gravity: -5 }).gravity).toBe(50);
  });

  it('ignores unknown ids, inherited names and values that are not finite numbers', () => {
    const tampered = { extra: 7, fuel: Number.NaN, gravity: Infinity, constructor: 4 };
    expect(resolveParams(SPECS, tampered)).toEqual({ gravity: 100, fuel: 15 });
  });
});

describe('the reserved assist threshold param', () => {
  it('specs the whole d100 at the game default, clamped into range', () => {
    expect(assistThresholdSpec(50)).toEqual({
      id: ASSIST_THRESHOLD_PARAM_ID,
      label: 'Flip a Quark threshold',
      unit: 'd100',
      min: 1,
      max: 100,
      default: 50,
      effect: 'A higher value makes the Flip a Quark roll harder to win.',
    });
    expect(assistThresholdSpec(0).default).toBe(1);
    expect(assistThresholdSpec(250).default).toBe(100);
  });

  it('resolves a tuned value, clamps it, and defaults when absent (old saves)', () => {
    const specs = [...SPECS, assistThresholdSpec(50)];
    expect(assistThresholdOf(specs)).toBe(50);
    expect(assistThresholdOf(specs, {})).toBe(50);
    expect(assistThresholdOf(specs, { assistThresholdPercent: 75 })).toBe(75);
    expect(assistThresholdOf(specs, { assistThresholdPercent: 400 })).toBe(100);
    expect(assistThresholdOf(specs, { assistThresholdPercent: Number.NaN })).toBe(50);
    // A spec list without the reserved spec rolls at even odds.
    expect(assistThresholdOf(SPECS, { assistThresholdPercent: 75 })).toBe(50);
  });
});
