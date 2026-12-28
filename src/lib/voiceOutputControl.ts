import type { SpeechOutputPrefs } from './speechOutputPrefs';
import type { SpeechVoiceInfo } from './speechVoices';

/** What the chat's speaker button needs: whether replies are spoken, and how to change that. */
export interface VoiceOutputToggle {
  /** False where the browser cannot speak; the button is then not shown. */
  readonly supported: boolean;
  readonly enabled: boolean;
  /** A reply is being spoken right now. */
  readonly speaking: boolean;
  readonly onEnabledChange: (enabled: boolean) => void;
  readonly onStop: () => void;
  /**
   * The player is about to talk (a microphone tap): stop StarBot mid-sentence so the microphone
   * does not hear it, and unlock speech for the reply on iPhone.
   */
  readonly onListenStart: () => void;
}

/** Everything the StarBot options panel shows and changes. */
export interface VoiceOutputControl extends VoiceOutputToggle {
  readonly prefs: SpeechOutputPrefs;
  /** The voices worth offering, best first. */
  readonly voices: readonly SpeechVoiceInfo[];
  /** The voice that Automatic stands for on this device. */
  readonly automaticVoice: SpeechVoiceInfo | null;
  readonly onVoiceChange: (voiceUri: string | null) => void;
  readonly onRateChange: (rate: number) => void;
  readonly onPitchChange: (pitch: number) => void;
  /** Speaks a sample line with the current settings. */
  readonly onTest: () => void;
}
