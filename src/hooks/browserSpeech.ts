import { createSpeechPlayer, type SpeechPlayer } from './speechPlayer';
import type { SpeechVoiceInfo } from '@/lib/speechVoices';

/** The device's installed voices as a store a component can subscribe to. */
export interface VoiceSource {
  subscribe: (listener: () => void) => () => void;
  /** The same array until the installed voices change. */
  getSnapshot: () => readonly SpeechVoiceInfo[];
}

type VoiceHost = Pick<SpeechSynthesis, 'getVoices' | 'addEventListener' | 'removeEventListener'>;

const NO_VOICES: readonly SpeechVoiceInfo[] = [];

function toInfo(voice: SpeechSynthesisVoice): SpeechVoiceInfo {
  return {
    voiceURI: voice.voiceURI,
    name: voice.name,
    lang: voice.lang,
    localService: voice.localService,
  };
}

/** Chrome lists no voices until its `voiceschanged` event; Safari lists them at once. */
export function createVoiceSource(host: VoiceHost): VoiceSource {
  let voices = NO_VOICES;
  let key = '';
  return {
    subscribe: (listener) => {
      host.addEventListener('voiceschanged', listener);
      return () => {
        host.removeEventListener('voiceschanged', listener);
      };
    },
    getSnapshot: () => {
      const installed = host.getVoices();
      const nextKey = installed.map((voice) => voice.voiceURI).join('|');
      if (nextKey !== key) {
        key = nextKey;
        voices = installed.map(toInfo);
      }
      return voices;
    },
  };
}

export interface BrowserSpeech {
  readonly player: SpeechPlayer;
  readonly voices: VoiceSource;
}

let cached: BrowserSpeech | null | undefined;

function createBrowserSpeech(): BrowserSpeech | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  if (typeof SpeechSynthesisUtterance === 'undefined') return null;
  const synth = window.speechSynthesis;
  return {
    player: createSpeechPlayer({
      synth,
      createUtterance: (text) => new SpeechSynthesisUtterance(text),
    }),
    voices: createVoiceSource(synth),
  };
}

/** The browser's speech output, or null where it has none. One shared player: one voice at a time. */
export function browserSpeech(): BrowserSpeech | null {
  if (cached === undefined) cached = createBrowserSpeech();
  return cached;
}
