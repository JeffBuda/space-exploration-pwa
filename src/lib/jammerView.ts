/** Display units for the Signal Jammer: the sim counts tenths of Hz, the screen shows Hz. */
import type { JammerWave } from '@/engine/minigames/signalJammer.types';

export interface WaveHz {
  readonly frequencyHz: number;
  readonly periodMs: number;
}

/** The jammer the player has dialled in; `engaged` stays false (a flat line) until the first move. */
export interface TuningHz extends WaveHz {
  readonly engaged: boolean;
}

export const hzOf = (tenths: number): number => tenths / 10;

export const tenthsOf = (hz: number): number => Math.round(hz * 10);

export function waveToHz(wave: JammerWave): WaveHz {
  return { frequencyHz: hzOf(wave.frequencyTenths), periodMs: wave.periodMs };
}
