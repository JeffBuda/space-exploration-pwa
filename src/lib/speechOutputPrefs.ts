import { isRecord } from '@/lib/records';
import { snapToStep } from '@/lib/snapToStep';
import { withStorageNamespace } from '@/lib/storageNamespace';

/**
 * How StarBot sounds when it reads a reply aloud. These belong to the device, not the run: the
 * installed voices differ per phone and computer, so they are never part of a save.
 */
export interface SpeechOutputPrefs {
  /** StarBot reads each reply aloud. Off until the player turns it on. */
  readonly enabled: boolean;
  /** `voiceURI` of the chosen voice; null lets the device pick its best English voice. */
  readonly voiceUri: string | null;
  /** Speaking speed as a multiplier of the voice's normal pace (1 = normal). */
  readonly rate: number;
  /** Voice pitch as a multiplier of the voice's normal pitch (1 = normal). */
  readonly pitch: number;
}

export interface SpeechSliderRange {
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

/** Outside 0.7–1.5× most voices turn too slow to follow or too fast to understand. */
export const SPEECH_RATE_RANGE: SpeechSliderRange = { min: 0.7, max: 1.5, step: 0.05 };
export const SPEECH_PITCH_RANGE: SpeechSliderRange = { min: 0.7, max: 1.3, step: 0.05 };

export const DEFAULT_SPEECH_OUTPUT_PREFS: SpeechOutputPrefs = {
  enabled: false,
  voiceUri: null,
  rate: 1,
  pitch: 1,
};

export const SPEECH_OUTPUT_PREFS_STORAGE_KEY = withStorageNamespace(
  'space-exploration:speech-output-prefs-v1'
);

function clampTo(range: SpeechSliderRange, value: number): number {
  return snapToStep(value, range.min, range.max, range.step);
}

export const clampSpeechRate = (value: number): number => clampTo(SPEECH_RATE_RANGE, value);
export const clampSpeechPitch = (value: number): number => clampTo(SPEECH_PITCH_RANGE, value);

function numberOr(fallback: number, clamp: (value: number) => number, value: unknown): number {
  return typeof value === 'number' ? clamp(value) : fallback;
}

/** Tolerant parser: anything malformed falls back to the defaults field by field. */
export function parseSpeechOutputPrefs(raw: string | null): SpeechOutputPrefs {
  if (!raw) return DEFAULT_SPEECH_OUTPUT_PREFS;
  try {
    const data: unknown = JSON.parse(raw);
    if (!isRecord(data)) return DEFAULT_SPEECH_OUTPUT_PREFS;
    return {
      enabled: data.enabled === true,
      voiceUri: typeof data.voiceUri === 'string' && data.voiceUri !== '' ? data.voiceUri : null,
      rate: numberOr(DEFAULT_SPEECH_OUTPUT_PREFS.rate, clampSpeechRate, data.rate),
      pitch: numberOr(DEFAULT_SPEECH_OUTPUT_PREFS.pitch, clampSpeechPitch, data.pitch),
    };
  } catch {
    return DEFAULT_SPEECH_OUTPUT_PREFS;
  }
}
