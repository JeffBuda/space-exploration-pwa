/** Display units for the Signal Jammer: the sim counts tenths of Hz, the screen shows Hz. */
import type { WaveShape } from '@/lib/waveform';
import type { MinigameResult } from '@/engine/minigames/minigame.types';
import { jammerLocks } from '../sim';
import type { JammerConfig, JammerWave } from '../types';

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

/** The played tuning from a held final state, when it carries one (a played run only). */
function playedTuning(
  finalState: unknown
): (JammerWave & { readonly engaged: boolean }) | undefined {
  if (typeof finalState !== 'object' || finalState === null) return undefined;
  if (
    !('frequencyTenths' in finalState) ||
    !('amplitudePercent' in finalState) ||
    !('engaged' in finalState)
  ) {
    return undefined;
  }
  const { frequencyTenths, amplitudePercent, engaged } = finalState;
  return typeof frequencyTenths === 'number' &&
    typeof amplitudePercent === 'number' &&
    typeof engaged === 'boolean'
    ? { frequencyTenths, amplitudePercent, engaged }
    : undefined;
}

/**
 * The Results lines for a Jammer run: which axes locked in the played run, and on a real loss
 * the toll the pirates take (the shell's stakes line; a practice loss takes nothing).
 */
export function jammerSummaryLines(
  result: MinigameResult,
  finalState: unknown,
  config: JammerConfig,
  stakes: string
): readonly string[] {
  const tuning = playedTuning(finalState);
  const locks = tuning ? jammerLocks(config.wave, tuning, config.tolerancePercent) : undefined;
  const locksLine = locks
    ? `Carrier locks: frequency ${locks.frequency ? 'locked' : 'unmatched'}, amplitude ${locks.amplitude ? 'locked' : 'unmatched'}.`
    : undefined;
  const tollLine =
    !result.won && !result.practice && stakes !== '' ? `Toll taken: ${stakes}.` : undefined;
  return [locksLine, tollLine].filter((line): line is string => line !== undefined);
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
