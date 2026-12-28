import { describe, expect, it } from 'vitest';
import {
  clampSpeechPitch,
  clampSpeechRate,
  DEFAULT_SPEECH_OUTPUT_PREFS,
  parseSpeechOutputPrefs,
  SPEECH_PITCH_RANGE,
  SPEECH_RATE_RANGE,
} from './speechOutputPrefs';

describe('parseSpeechOutputPrefs', () => {
  it('uses the defaults when nothing is stored', () => {
    expect(parseSpeechOutputPrefs(null)).toEqual(DEFAULT_SPEECH_OUTPUT_PREFS);
    expect(parseSpeechOutputPrefs('')).toEqual(DEFAULT_SPEECH_OUTPUT_PREFS);
    expect(DEFAULT_SPEECH_OUTPUT_PREFS.enabled).toBe(false);
  });

  it('reads a stored choice back', () => {
    const stored = JSON.stringify({ enabled: true, voiceUri: 'v1', rate: 1.2, pitch: 0.9 });
    expect(parseSpeechOutputPrefs(stored)).toEqual({
      enabled: true,
      voiceUri: 'v1',
      rate: 1.2,
      pitch: 0.9,
    });
  });

  it('falls back field by field when a value is malformed', () => {
    const stored = JSON.stringify({ enabled: 'yes', voiceUri: 7, rate: 'fast', pitch: null });
    expect(parseSpeechOutputPrefs(stored)).toEqual(DEFAULT_SPEECH_OUTPUT_PREFS);
    expect(parseSpeechOutputPrefs(JSON.stringify({ voiceUri: '' })).voiceUri).toBeNull();
  });

  it('clamps a stored rate or pitch that is out of range', () => {
    const parsed = parseSpeechOutputPrefs(JSON.stringify({ rate: 9, pitch: 0 }));
    expect(parsed.rate).toBe(SPEECH_RATE_RANGE.max);
    expect(parsed.pitch).toBe(SPEECH_PITCH_RANGE.min);
  });

  it('survives text that is not JSON', () => {
    expect(parseSpeechOutputPrefs('{oops')).toEqual(DEFAULT_SPEECH_OUTPUT_PREFS);
    expect(parseSpeechOutputPrefs('null')).toEqual(DEFAULT_SPEECH_OUTPUT_PREFS);
  });
});

describe('clamping', () => {
  it('snaps a rate to its step and keeps it in range', () => {
    expect(clampSpeechRate(1.07)).toBe(1.05);
    expect(clampSpeechRate(0.1)).toBe(SPEECH_RATE_RANGE.min);
    expect(clampSpeechRate(Number.NaN)).toBe(SPEECH_RATE_RANGE.min);
  });

  it('snaps a pitch to its step and keeps it in range', () => {
    expect(clampSpeechPitch(1.12)).toBe(1.1);
    expect(clampSpeechPitch(5)).toBe(SPEECH_PITCH_RANGE.max);
  });
});
