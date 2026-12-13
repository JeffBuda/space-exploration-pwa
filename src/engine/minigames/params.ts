import { lookup } from '@/lib/records';
import { ASSIST_THRESHOLD_PARAM_ID, type Params } from './minigame.types';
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

/** One whole-number tuning spec; lets a game's spec list read as one line per knob. */
export function paramSpec(
  id: string,
  label: string,
  unit: string,
  min: number,
  max: number,
  defaultValue: number,
  effect: string
): ParamSpec {
  return { id, label, unit, min, max, default: defaultValue, effect };
}

/** `value` rounded to a whole number and clamped to the spec's range. */
export const clampParam = (spec: ParamSpec, value: number): number =>
  Math.min(spec.max, Math.max(spec.min, Math.round(value)));

/**
 * The value of every spec: a finite override clamped to the spec's range, else the default.
 * Unknown ids are dropped, so an old or tampered snapshot can never add a parameter.
 */
/**
 * The reserved Flip-a-Quark threshold spec every binding carries: a d100 roll at or above the
 * threshold wins, so 1 always wins and 100 wins only on a natural 100. `defaultThreshold` is the
 * game's own `assistThreshold`, clamped into the d100 range.
 */
export function assistThresholdSpec(defaultThreshold: number): ParamSpec {
  const spec: ParamSpec = {
    id: ASSIST_THRESHOLD_PARAM_ID,
    label: 'Flip a Quark threshold',
    unit: 'd100',
    min: 1,
    max: 100,
    default: 50,
    effect: 'A higher value makes the Flip a Quark roll harder to win.',
  };
  return { ...spec, default: clampParam(spec, defaultThreshold) };
}

/**
 * The threshold a run rolls against: the resolved reserved parameter under `specs`, so a tuned
 * run (Debug tab, practice) uses its own value while the bare roll keeps the game's default.
 * A spec list without the reserved spec (a test double) rolls at even odds.
 */
export function assistThresholdOf(specs: readonly ParamSpec[], overrides?: Params): number {
  const value = lookup(resolveParams(specs, overrides), ASSIST_THRESHOLD_PARAM_ID);
  if (value !== undefined) return value;
  return specs.find((spec) => spec.id === ASSIST_THRESHOLD_PARAM_ID)?.default ?? 50;
}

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
