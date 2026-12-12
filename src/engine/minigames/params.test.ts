import { describe, expect, it } from 'vitest';
import { resolveParams, type ParamSpec } from './params';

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
