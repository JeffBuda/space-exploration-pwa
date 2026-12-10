/** Display units for the Signal Jammer: the sim counts tenths of Hz, the screen shows Hz. */
import type { WaveShape } from '@/lib/waveform';
import type { JammerWave } from '../types';

export interface WaveHz {
  readonly frequencyHz: number;
  /** Wave height as a whole percent of full height. */
  readonly amplitudePercent: number;
}

/** The jammer the player has dialled in; `engaged` stays false (a flat line) until the first move. */
export interface TuningHz extends WaveHz {
  readonly engaged: boolean;
}

export const hzOf = (tenths: number): number => tenths / 10;

export const tenthsOf = (hz: number): number => Math.round(hz * 10);

export function waveToHz(wave: JammerWave): WaveHz {
  return { frequencyHz: hzOf(wave.frequencyTenths), amplitudePercent: wave.amplitudePercent };
}

/**
 * The scope shape of a wave. Frequency sets the cycles across the scope and amplitude sets the
 * height. The scroll period is the wave's own period (1 / frequency), so every wave drifts at the
 * same speed and frequency alone sets the wavelength. A flat jammer draws no height.
 */
export function scopeShapeOf(wave: WaveHz, engaged = true): WaveShape {
  return {
    cycles: wave.frequencyHz,
    periodMs: 1000 / wave.frequencyHz,
    amplitude: engaged ? wave.amplitudePercent / 100 : 0,
  };
}
