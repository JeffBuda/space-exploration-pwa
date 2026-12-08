/** Oscilloscope render math: cosmetic only, never read by game rules. */

export interface WaveShape {
  /** Whole cycles drawn across the scope width. */
  readonly cycles: number;
  /** Milliseconds for the pattern to scroll one full cycle. */
  readonly periodMs: number;
  /** 0 (flat) to 1 (full height). */
  readonly amplitude: number;
}

/** Height of the harmonic wobble, as a fraction of full height. */
const NOISE_AMPLITUDE = 0.06;
const TAU = Math.PI * 2;

/** Wave height (-1..1) at horizontal position `x` (0..1) and animation time `timeMs`. */
export function waveAt(shape: WaveShape, x: number, timeMs: number): number {
  const carrier = Math.sin(TAU * (shape.cycles * x - timeMs / shape.periodMs));
  const wobble =
    Math.sin(TAU * (7.3 * x + timeMs / 1700)) * Math.sin(TAU * (2.1 * x - timeMs / 900));
  return shape.amplitude * 0.9 * carrier + NOISE_AMPLITUDE * wobble;
}

/** SVG path data tracing `shape` across a `width` × `height` box with `points` segments. */
export function wavePath(shape: WaveShape, timeMs: number, width: number, height: number): string {
  const points = 96;
  const mid = height / 2;
  return Array.from({ length: points + 1 }, (_, i) => {
    const x = i / points;
    const y = mid - waveAt(shape, x, timeMs) * mid;
    return `${i === 0 ? 'M' : 'L'}${(x * width).toFixed(1)} ${y.toFixed(1)}`;
  }).join(' ');
}
