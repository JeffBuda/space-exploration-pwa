import { VOICE_MAX_TAKE_SECONDS } from '@/lib/voiceModel';
import { canRunOnDeviceVoice, type VoiceEnvironment } from '@/lib/voiceEngineSelection';
import { micCapture } from './onDeviceMicCapture';
import { OnDeviceVoiceController } from './onDeviceVoiceController';
import { createWhisperModel } from './onDeviceWhisperModel';

/** The environment of a renderer with no browser, such as the server-side render in tests. */
const NO_BROWSER: VoiceEnvironment = {
  userAgent: '',
  maxTouchPoints: 0,
  search: '',
  canRecordAudio: false,
  canRunWasm: false,
};

/** What this browser offers, read where `navigator` and `location` exist. */
export function readVoiceEnvironment(): VoiceEnvironment {
  if (typeof navigator === 'undefined' || typeof location === 'undefined') return NO_BROWSER;
  return {
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints,
    search: location.search,
    canRecordAudio:
      typeof MediaRecorder !== 'undefined' &&
      'mediaDevices' in navigator &&
      typeof navigator.mediaDevices.getUserMedia === 'function',
    canRunWasm: typeof WebAssembly !== 'undefined',
  };
}

let shared: OnDeviceVoiceController | null = null;

/**
 * The one controller of the page. The model, its download and the player's consent outlive the
 * chat drawer, which unmounts whenever another tab opens.
 */
export function sharedOnDeviceVoice(): OnDeviceVoiceController {
  shared ??= new OnDeviceVoiceController({
    capture: micCapture,
    model: createWhisperModel(),
    supported: () => canRunOnDeviceVoice(readVoiceEnvironment()),
    maxTakeMs: VOICE_MAX_TAKE_SECONDS * 1000,
  });
  return shared;
}
