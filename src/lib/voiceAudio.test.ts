import { describe, expect, it } from 'vitest';
import { judgeClip, peakAmplitude, resampleMono } from './voiceAudio';
import { VOICE_SAMPLE_RATE } from './voiceModel';

function tone(seconds: number, amplitude: number, rate = VOICE_SAMPLE_RATE): Float32Array {
  const samples = new Float32Array(Math.round(seconds * rate));
  for (let i = 0; i < samples.length; i += 1) {
    samples[i] = amplitude * Math.sin((2 * Math.PI * 440 * i) / rate);
  }
  return samples;
}

describe('resampleMono', () => {
  it('returns the input untouched at the same rate', () => {
    const input = Float32Array.of(0.1, 0.2, 0.3);
    expect(resampleMono(input, 16_000, 16_000)).toBe(input);
  });

  it('averages the samples each output sample covers when downsampling', () => {
    const input = Float32Array.of(0, 1, 0, 1, 0, 1);
    const output = resampleMono(input, 48_000, 16_000);
    expect(output).toHaveLength(2);
    expect(output[0]).toBeCloseTo(1 / 3, 5);
    expect(output[1]).toBeCloseTo(2 / 3, 5);
  });

  it('turns one second at 48 kHz into one second at 16 kHz and keeps a tone audible', () => {
    const output = resampleMono(tone(1, 0.5, 48_000), 48_000, VOICE_SAMPLE_RATE);
    expect(output).toHaveLength(VOICE_SAMPLE_RATE);
    expect(peakAmplitude(output)).toBeGreaterThan(0.4);
  });

  it('handles fractional ratios such as 44.1 kHz', () => {
    const output = resampleMono(tone(1, 0.5, 44_100), 44_100, VOICE_SAMPLE_RATE);
    expect(output).toHaveLength(VOICE_SAMPLE_RATE);
  });

  it('returns an empty clip for empty input', () => {
    expect(resampleMono(new Float32Array(0), 48_000, 16_000)).toHaveLength(0);
  });
});

describe('peakAmplitude', () => {
  it('is the largest absolute sample', () => {
    expect(peakAmplitude(Float32Array.of(0.1, -0.7, 0.3))).toBeCloseTo(0.7, 5);
    expect(peakAmplitude(new Float32Array(0))).toBe(0);
  });
});

describe('judgeClip', () => {
  it('accepts a second of audible sound', () => {
    expect(judgeClip(tone(1, 0.2))).toBe('ok');
  });

  it('calls a tap too short to be speech', () => {
    expect(judgeClip(tone(0.1, 0.2))).toBe('too-short');
    expect(judgeClip(new Float32Array(0))).toBe('too-short');
  });

  it('calls a stream of zeros, or a signal far below speech, silent', () => {
    expect(judgeClip(new Float32Array(VOICE_SAMPLE_RATE))).toBe('silent');
    expect(judgeClip(tone(1, 0.002))).toBe('silent');
  });
});
