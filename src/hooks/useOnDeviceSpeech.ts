import { useCallback, useState, useSyncExternalStore } from 'react';
import { noop } from '@/lib/noop';
import { VOICE_MODEL_DOWNLOAD_MB } from '@/lib/voiceModel';
import { sharedOnDeviceVoice } from './onDeviceVoiceBrowser';
import type { OnDeviceVoiceController } from './onDeviceVoiceController';
import type { OnDeviceSnapshot, OnDeviceStage } from './onDeviceVoiceTypes';
import type { SpeechRecognitionPhase } from './speechSessionState';
import type { SpeechRecognitionControl } from './useSpeechRecognition';

export interface UseOnDeviceSpeechOptions {
  /** Called once with the recognized text of a take, ready for the normal chat pipeline. */
  readonly onFinalTranscript?: (text: string) => void;
  /** Only an enabled hook subscribes, so browsers that use Web Speech never touch the model. */
  readonly enabled?: boolean;
  /** Replaces the page's shared controller, for tests and stories. */
  readonly controller?: OnDeviceVoiceController;
}

const PHASE_BY_STAGE: Readonly<Record<OnDeviceStage, SpeechRecognitionPhase>> = {
  idle: 'idle',
  consent: 'idle',
  downloading: 'idle',
  starting: 'starting',
  listening: 'listening',
  transcribing: 'stopping',
};

/** The shared voice control the chat composer renders, backed by a controller's snapshot. */
export function onDeviceControl(
  controller: OnDeviceVoiceController,
  snapshot: OnDeviceSnapshot
): SpeechRecognitionControl {
  const { stage, error, progress, notice } = snapshot;
  return {
    isSupported: controller.supported,
    isListening: stage === 'starting' || stage === 'listening',
    speechState: PHASE_BY_STAGE[stage],
    isStarting: stage === 'starting',
    isStopping: stage === 'transcribing',
    interimTranscript: '',
    error: error?.message ?? null,
    errorCode: error?.code ?? null,
    startListening: () => {
      controller.startListening();
    },
    stopListening: () => {
      controller.stopListening();
    },
    toggleListening: () => {
      controller.toggle();
    },
    clearError: () => {
      controller.clearError();
    },
    onDevice: {
      stage,
      progress,
      notice,
      downloadMegabytes: VOICE_MODEL_DOWNLOAD_MB,
      confirmDownload: controller.confirmDownload,
      declineDownload: controller.declineDownload,
    },
  };
}

/**
 * Push-to-talk that recognizes speech on the device with a downloaded model, for iPhone and iPad
 * where the Web Speech API stops answering after its first use. The text goes to
 * `onFinalTranscript` exactly like a typed line.
 */
export function useOnDeviceSpeech(
  options: UseOnDeviceSpeechOptions = {}
): SpeechRecognitionControl {
  const { onFinalTranscript, enabled = true } = options;
  const [controller] = useState(() => options.controller ?? sharedOnDeviceVoice());
  const subscribe = useCallback(
    (notify: () => void) => (enabled ? controller.subscribe(notify, onFinalTranscript) : noop),
    [controller, enabled, onFinalTranscript]
  );
  const snapshot = useSyncExternalStore(subscribe, controller.getSnapshot, controller.getSnapshot);
  return onDeviceControl(controller, snapshot);
}
