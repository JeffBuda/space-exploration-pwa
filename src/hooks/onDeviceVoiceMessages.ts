import { VOICE_MODEL_DOWNLOAD_MB } from '@/lib/voiceModel';
import { isRecord, lookup } from '@/lib/records';
import { SPEECH_ERROR_MESSAGES, SPEECH_FALLBACK_ERROR } from './speechSessionState';

const ON_DEVICE_MESSAGES: Readonly<Record<string, string>> = {
  'audio-silent':
    'The microphone sent silence. Check your audio input (a Bluetooth device can take over the microphone), then try again.',
  'model-load-failed':
    'The voice model could not be downloaded. Check your connection and try again, or type your command.',
  'download-declined': `Voice needs a one-time ${String(VOICE_MODEL_DOWNLOAD_MB)} MB download. Tap the microphone to set it up, or type your command.`,
};

export function onDeviceErrorMessage(code: string): string {
  return (
    lookup(ON_DEVICE_MESSAGES, code) ?? lookup(SPEECH_ERROR_MESSAGES, code) ?? SPEECH_FALLBACK_ERROR
  );
}

/** Web Speech error code for a rejected `getUserMedia` or `MediaRecorder` start. */
export function captureErrorCode(error: unknown): string {
  const name = isRecord(error) ? error.name : undefined;
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'not-allowed';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'audio-capture';
  return 'start-failed';
}
