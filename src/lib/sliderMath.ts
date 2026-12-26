function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** Where `value` sits between `min` (0) and `max` (1), clamped to the track. */
export function fractionOf(value: number, min: number, max: number): number {
  return max > min ? clamp01((value - min) / (max - min)) : 0;
}

/** The value `fraction` of the way from `min` to `max`. */
export function valueAtFraction(fraction: number, min: number, max: number): number {
  return min + clamp01(fraction) * (max - min);
}

/**
 * How far up a vertical track a pointer is: 0 at the bottom, 1 at the top. `inset` is the
 * distance from each end the thumb's centre cannot pass (half the thumb), so the thumb stays
 * inside the track and sits under the pointer.
 */
export function fractionAtPointer(
  clientY: number,
  track: { top: number; height: number },
  inset: number
): number {
  const travel = track.height - 2 * inset;
  return travel > 0 ? clamp01(1 - (clientY - track.top - inset) / travel) : 0;
}

export interface SliderRange {
  min: number;
  max: number;
  /** One arrow press; Page Up / Page Down move ten of these. */
  step: number;
}

const PAGE_STEPS = 10;

/** The value a key moves a slider to, or null when the key is not a slider key. */
export function valueAfterKey(key: string, value: number, range: SliderRange): number | null {
  const { min, max, step } = range;
  const delta = keyDelta(key, step);
  if (delta !== null) return Math.min(max, Math.max(min, value + delta));
  if (key === 'Home') return min;
  return key === 'End' ? max : null;
}

function keyDelta(key: string, step: number): number | null {
  switch (key) {
    case 'ArrowUp':
    case 'ArrowRight':
      return step;
    case 'ArrowDown':
    case 'ArrowLeft':
      return -step;
    case 'PageUp':
      return step * PAGE_STEPS;
    case 'PageDown':
      return -step * PAGE_STEPS;
    default:
      return null;
  }
}
