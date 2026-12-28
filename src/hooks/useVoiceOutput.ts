import { useState, useSyncExternalStore } from 'react';
import { browserSpeech, type BrowserSpeech } from './browserSpeech';
import { noop } from '@/lib/noop';
import {
  clampSpeechPitch,
  clampSpeechRate,
  DEFAULT_SPEECH_OUTPUT_PREFS,
  parseSpeechOutputPrefs,
  SPEECH_OUTPUT_PREFS_STORAGE_KEY,
  type SpeechOutputPrefs,
} from '@/lib/speechOutputPrefs';
import { speechChunksFor } from '@/lib/speechText';
import { rankVoices, resolveVoice, type SpeechVoiceInfo } from '@/lib/speechVoices';
import type { VoiceOutputControl } from '@/lib/voiceOutputControl';

const SAMPLE_LINE = 'This is how StarBot will sound.';
const VOICE_ON_LINE = 'Voice replies on.';
const NO_VOICES: readonly SpeechVoiceInfo[] = [];

const subscribeNothing = (): (() => void) => noop;
const noVoices = (): readonly SpeechVoiceInfo[] => NO_VOICES;
const notSpeaking = (): boolean => false;

function readStoredPrefs(): SpeechOutputPrefs {
  try {
    return parseSpeechOutputPrefs(window.localStorage.getItem(SPEECH_OUTPUT_PREFS_STORAGE_KEY));
  } catch {
    return DEFAULT_SPEECH_OUTPUT_PREFS;
  }
}

function writeStoredPrefs(prefs: SpeechOutputPrefs): void {
  try {
    window.localStorage.setItem(SPEECH_OUTPUT_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Storage may be unavailable (private mode); the choice just won't outlive this visit.
  }
}

export interface VoiceOutputBinding {
  /** What the chat's speaker button and the options panel read and change. */
  readonly control: VoiceOutputControl;
  /** Reads the replies a command just produced aloud, when voice replies are on. */
  readonly speakReplies: (replies: readonly string[]) => void;
}

/**
 * StarBot's spoken replies: the device-level choices (on/off, voice, rate, pitch), persisted to
 * localStorage, and the browser's speech player. Presentation only; it never touches game state.
 * Pass `null` for a browser without speech.
 */
export function useVoiceOutput(speech: BrowserSpeech | null = browserSpeech()): VoiceOutputBinding {
  const [prefs, setPrefs] = useState(readStoredPrefs);
  const installed = useSyncExternalStore(
    speech?.voices.subscribe ?? subscribeNothing,
    speech?.voices.getSnapshot ?? noVoices,
    noVoices
  );
  const speaking = useSyncExternalStore(
    speech?.player.subscribe ?? subscribeNothing,
    () => speech?.player.isSpeaking() ?? false,
    notSpeaking
  );

  const speakWith = (text: string, using: SpeechOutputPrefs): void => {
    speech?.player.speak({
      chunks: speechChunksFor(text),
      voiceUri: resolveVoice(installed, using.voiceUri)?.voiceURI ?? null,
      rate: using.rate,
      pitch: using.pitch,
    });
  };

  const change = (patch: Partial<SpeechOutputPrefs>): SpeechOutputPrefs => {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    writeStoredPrefs(next);
    return next;
  };

  const control: VoiceOutputControl = {
    supported: speech !== null,
    enabled: prefs.enabled,
    speaking,
    prefs,
    voices: rankVoices(installed),
    automaticVoice: resolveVoice(installed, null),
    onEnabledChange: (enabled) => {
      const next = change({ enabled });
      if (enabled) speakWith(VOICE_ON_LINE, next);
      else speech?.player.cancel();
    },
    onVoiceChange: (voiceUri) => {
      speakWith(SAMPLE_LINE, change({ voiceUri }));
    },
    onRateChange: (rate) => {
      change({ rate: clampSpeechRate(rate) });
    },
    onPitchChange: (pitch) => {
      change({ pitch: clampSpeechPitch(pitch) });
    },
    onTest: () => {
      speakWith(SAMPLE_LINE, prefs);
    },
    onStop: () => {
      speech?.player.cancel();
    },
    onListenStart: () => {
      if (prefs.enabled) speech?.player.prime();
    },
  };

  return {
    control,
    speakReplies: (replies) => {
      if (prefs.enabled && replies.length > 0) speakWith(replies.join(' '), prefs);
    },
  };
}
