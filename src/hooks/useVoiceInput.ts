import { useState } from 'react';
import { pickVoiceEngine } from '@/lib/voiceEngineSelection';
import { readVoiceEnvironment } from './onDeviceVoiceBrowser';
import { useOnDeviceSpeech } from './useOnDeviceSpeech';
import {
  useSpeechRecognition,
  type SpeechRecognitionControl,
  type UseSpeechRecognitionOptions,
} from './useSpeechRecognition';

/**
 * The chat's voice input: on-device recognition on iPhone and iPad, where Web Speech answers
 * once per page load, and the native Web Speech API everywhere else. The engine is chosen once
 * per mount and both engines share one control, so the composer never knows which one runs.
 */
export function useVoiceInput(options: UseSpeechRecognitionOptions = {}): SpeechRecognitionControl {
  const [engine] = useState(() => pickVoiceEngine(readVoiceEnvironment()));
  const webSpeech = useSpeechRecognition(options);
  const onDevice = useOnDeviceSpeech({
    onFinalTranscript: options.onFinalTranscript,
    enabled: engine === 'on-device',
  });
  return engine === 'on-device' ? onDevice : webSpeech;
}
