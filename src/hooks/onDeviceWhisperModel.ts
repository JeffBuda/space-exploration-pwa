import { isRecord } from '@/lib/records';
import { createDownloadMeter } from '@/lib/voiceDownload';
import {
  VOICE_LIBRARY_URL,
  VOICE_MODEL_CACHE_NAME,
  VOICE_MODEL_DOWNLOAD_BYTES,
  VOICE_MODEL_DTYPE,
  VOICE_MODEL_ID,
  VOICE_MODEL_REQUIRED_FILES,
} from '@/lib/voiceModel';
import { extractTranscriptText } from '@/lib/voiceTranscript';
import type { SpeechModel } from './onDeviceVoiceTypes';

type Recognizer = (audio: Float32Array, options: Record<string, unknown>) => Promise<unknown>;

interface PipelineOptions {
  readonly device: 'wasm';
  readonly dtype: string;
  readonly progress_callback: (event: unknown) => void;
}

/** The slice of transformers.js this feature uses. */
export interface SpeechLibrary {
  readonly pipeline: (
    task: 'automatic-speech-recognition',
    model: string,
    options: PipelineOptions
  ) => Promise<Recognizer>;
}

function isSpeechLibrary(value: unknown): value is SpeechLibrary {
  return isRecord(value) && typeof value.pipeline === 'function';
}

/** Loads the pinned library from its CDN; a bundler cannot resolve it, so it stays out of the app bundle. */
async function importSpeechLibrary(): Promise<SpeechLibrary> {
  const loaded: unknown = await import(/* @vite-ignore */ VOICE_LIBRARY_URL);
  if (!isSpeechLibrary(loaded)) throw new Error('The speech library has an unexpected shape.');
  return loaded;
}

/** True when every required model file is in the Cache API store transformers.js fills. */
async function modelFilesAreCached(): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  const cache = await caches.open(VOICE_MODEL_CACHE_NAME);
  const urls = (await cache.keys()).map((request) => request.url);
  return VOICE_MODEL_REQUIRED_FILES.every((file) =>
    urls.some((url) => url.includes(VOICE_MODEL_ID) && url.includes(file))
  );
}

export interface WhisperModelDeps {
  readonly importLibrary?: () => Promise<SpeechLibrary>;
  readonly isCached?: () => Promise<boolean>;
}

/**
 * Whisper tiny.en, 8-bit, in WebAssembly. The library and the model files are fetched on the
 * first `load`; the browser's cache keeps them for later visits. The phone test measured about
 * 1.5 s per take on an iPhone 15, whatever the take's length up to 30 s.
 */
export function createWhisperModel(deps: WhisperModelDeps = {}): SpeechModel {
  const importLibrary = deps.importLibrary ?? importSpeechLibrary;
  let recognizer: Recognizer | null = null;
  return {
    isCached: deps.isCached ?? modelFilesAreCached,
    load: async (onProgress) => {
      const library = await importLibrary();
      const meter = createDownloadMeter(VOICE_MODEL_DOWNLOAD_BYTES);
      recognizer = await library.pipeline('automatic-speech-recognition', VOICE_MODEL_ID, {
        device: 'wasm',
        dtype: VOICE_MODEL_DTYPE,
        progress_callback: (event) => {
          const fraction = meter(event);
          if (fraction !== null) onProgress(fraction);
        },
      });
    },
    transcribe: async (samples) => {
      if (recognizer === null) throw new Error('The speech model is not loaded.');
      return extractTranscriptText(await recognizer(samples, {}));
    },
  };
}
