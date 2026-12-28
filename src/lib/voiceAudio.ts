import { VOICE_MIN_TAKE_SECONDS, VOICE_SAMPLE_RATE, VOICE_SILENCE_PEAK } from './voiceModel';

/**
 * Mono resampling by averaging the source samples each output sample covers. It is a plain box
 * filter, enough for speech going into a 16 kHz model, and it does not depend on how a browser's
 * offline audio context treats unusual sample rates.
 */
export function resampleMono(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate === toRate) return input;
  const ratio = fromRate / toRate;
  const output = new Float32Array(Math.floor(input.length / ratio));
  for (let i = 0; i < output.length; i += 1) {
    const end = Math.min((i + 1) * ratio, input.length);
    let position = i * ratio;
    let sum = 0;
    let weight = 0;
    while (position < end) {
      const index = Math.floor(position);
      const next = Math.min(index + 1, end);
      sum += (input[index] ?? 0) * (next - position);
      weight += next - position;
      position = next;
    }
    output[i] = weight > 0 ? sum / weight : 0;
  }
  return output;
}

/** Largest absolute sample, 0 to 1. */
export function peakAmplitude(samples: Float32Array): number {
  let peak = 0;
  for (const value of samples) peak = Math.max(peak, Math.abs(value));
  return peak;
}

/** What a captured take is worth sending to the model. */
export type ClipVerdict = 'ok' | 'too-short' | 'silent';

/**
 * `silent` means the microphone delivered nothing: all zeros, as when a Bluetooth headset takes
 * over the input, or a signal far below speech.
 */
export function judgeClip(samples: Float32Array): ClipVerdict {
  if (samples.length < VOICE_MIN_TAKE_SECONDS * VOICE_SAMPLE_RATE) return 'too-short';
  return peakAmplitude(samples) < VOICE_SILENCE_PEAK ? 'silent' : 'ok';
}
