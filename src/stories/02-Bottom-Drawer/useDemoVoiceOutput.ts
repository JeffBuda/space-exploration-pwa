import { useState } from 'react';
import {
  clampSpeechPitch,
  clampSpeechRate,
  DEFAULT_SPEECH_OUTPUT_PREFS,
  type SpeechOutputPrefs,
} from '@/lib/speechOutputPrefs';
import type { SpeechVoiceInfo } from '@/lib/speechVoices';
import type { VoiceOutputControl } from '@/lib/voiceOutputControl';

export const DEMO_VOICES: readonly SpeechVoiceInfo[] = [
  { voiceURI: 'demo:samantha', name: 'Samantha', lang: 'en-US', localService: true },
  { voiceURI: 'demo:daniel', name: 'Daniel', lang: 'en-GB', localService: true },
  { voiceURI: 'demo:jenny', name: 'Jenny', lang: 'en-US', localService: false },
];

interface DemoVoiceOptions {
  readonly enabled?: boolean;
  readonly supported?: boolean;
  /** Shows the Stop button, as while a reply is being spoken. */
  readonly speaking?: boolean;
}

/**
 * A stateful stand-in for `useVoiceOutput`, so stories can flip the switch and move the sliders
 * without the browser actually speaking.
 */
export function useDemoVoiceOutput({
  enabled = false,
  supported = true,
  speaking = false,
}: DemoVoiceOptions = {}): VoiceOutputControl {
  const [prefs, setPrefs] = useState<SpeechOutputPrefs>({
    ...DEFAULT_SPEECH_OUTPUT_PREFS,
    enabled,
  });
  const change = (patch: Partial<SpeechOutputPrefs>): void => {
    setPrefs((current) => ({ ...current, ...patch }));
  };
  const nothing = (): void => undefined;
  return {
    supported,
    enabled: prefs.enabled,
    speaking,
    prefs,
    voices: DEMO_VOICES,
    automaticVoice: DEMO_VOICES[0],
    onEnabledChange: (next) => {
      change({ enabled: next });
    },
    onVoiceChange: (voiceUri) => {
      change({ voiceUri });
    },
    onRateChange: (rate) => {
      change({ rate: clampSpeechRate(rate) });
    },
    onPitchChange: (pitch) => {
      change({ pitch: clampSpeechPitch(pitch) });
    },
    onStop: nothing,
    onListenStart: nothing,
    onTest: nothing,
  };
}
