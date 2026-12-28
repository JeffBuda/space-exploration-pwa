/** Where one on-device voice take stands, from the tap that starts it to the text it produces. */
export type OnDeviceStage =
  'idle' | 'consent' | 'downloading' | 'starting' | 'listening' | 'transcribing';

export interface OnDeviceError {
  readonly code: string;
  readonly message: string;
}

/** Everything the controller publishes; replaced, never mutated, so a store can compare by identity. */
export interface OnDeviceSnapshot {
  readonly stage: OnDeviceStage;
  /** 0 to 1 while the model downloads, otherwise null. */
  readonly progress: number | null;
  readonly error: OnDeviceError | null;
  /** A short note for the status line, such as "voice is ready", or null. */
  readonly notice: string | null;
}

/** The part of the voice control that exists only for the on-device engine. */
export interface OnDeviceVoiceStatus {
  readonly stage: OnDeviceStage;
  readonly progress: number | null;
  readonly notice: string | null;
  readonly downloadMegabytes: number;
  readonly confirmDownload: () => void;
  readonly declineDownload: () => void;
}

/** One open microphone take. */
export interface MicTake {
  /** Ends the take and resolves with mono audio at 16 kHz, then releases the microphone. */
  readonly stop: () => Promise<Float32Array>;
  /** Releases the microphone and discards the audio. */
  readonly cancel: () => void;
}

export interface AudioCapture {
  /** Opens the microphone and starts recording; rejects with the browser's own error. */
  readonly begin: () => Promise<MicTake>;
}

export interface SpeechModel {
  /** True when every model file is already stored on the device. */
  readonly isCached: () => Promise<boolean>;
  /** Downloads the model files if needed and readies the recognizer; `onProgress` gets 0 to 1. */
  readonly load: (onProgress: (fraction: number) => void) => Promise<void>;
  /** Recognizes 16 kHz mono audio; only valid after `load` resolved. */
  readonly transcribe: (samples: Float32Array) => Promise<string>;
}
