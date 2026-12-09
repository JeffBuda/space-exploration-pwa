import { lookup } from '@/lib/records';
import type { Params } from './minigame.types';
/** Tunable integer parameters of a minigame. Sims are integer machines, so every value is whole. */

export interface ParamSpec {
  readonly id: string;
  /** Shown in the Debug tab and in chat. */
  readonly label: string;
  readonly unit: string;
  readonly min: number;
  readonly max: number;
  readonly default: number;
  /** One sentence: what a higher value does to the player. */
  readonly effect: string;
}

/** `value` rounded to a whole number and clamped to the spec's range. */
export const clampParam = (spec: ParamSpec, value: number): number =>
  Math.min(spec.max, Math.max(spec.min, Math.round(value)));

/**
 * The value of every spec: a finite override clamped to the spec's range, else the default.
 * Unknown ids are dropped, so an old or tampered snapshot can never add a parameter.
 */
export function resolveParams(specs: readonly ParamSpec[], overrides?: Params): Params {
  return Object.fromEntries(
    specs.map((spec) => {
      const value = overrides === undefined ? undefined : lookup(overrides, spec.id);
      return [
        spec.id,
        typeof value === 'number' && Number.isFinite(value)
          ? clampParam(spec, value)
          : spec.default,
      ];
    })
  );
}
