import type { OnDeviceVoiceStatus } from '@/hooks/onDeviceVoiceTypes';
import type { SpeechRecognitionControl } from '@/hooks/useSpeechRecognition';

/** Status line for the on-device stages that have words of their own, otherwise null. */
function onDeviceStatusText(status: OnDeviceVoiceStatus): string | null {
  switch (status.stage) {
    case 'consent':
      return `Voice runs on your device and needs a one-time ${String(status.downloadMegabytes)} MB download.`;
    case 'downloading':
      return `Downloading the voice model… ${String(Math.round((status.progress ?? 0) * 100))}%`;
    case 'transcribing':
      return 'Transcribing…';
    case 'idle':
      return status.notice;
    case 'starting':
    case 'listening':
      return null;
  }
}

/** The live status line of the voice bar: the last error, the stage, or the interim transcript. */
export function voiceStatusText(speech: SpeechRecognitionControl): string | null {
  const { error, interimTranscript, isListening, isStarting, isStopping, onDevice } = speech;
  if (error !== null) return error;
  const stageText = onDevice ? onDeviceStatusText(onDevice) : null;
  if (stageText !== null) return stageText;
  if (interimTranscript !== '') return `Listening… “${interimTranscript}”`;
  if (isStopping) return 'Stopping…';
  if (isStarting) return 'Starting…';
  return isListening ? 'Listening…' : null;
}

/** Visible label of the microphone button for the stage it is in. */
export function micButtonLabel(speech: SpeechRecognitionControl): string {
  const { isStarting, isListening, isStopping, onDevice } = speech;
  if (onDevice?.stage === 'downloading') return 'Downloading voice…';
  if (onDevice?.stage === 'transcribing') return 'Transcribing… Tap to Cancel';
  if (isStopping) return 'Stopping… Tap to Force Stop';
  if (isStarting) return 'Starting… Tap to Stop';
  return isListening ? 'Listening… Tap to Stop' : 'Tap to Speak';
}
