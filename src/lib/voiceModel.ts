/**
 * The on-device speech model StarBot's voice input falls back to on iPhone and iPad, where the
 * Web Speech API answers once and then goes silent until the browser restarts (WebKit bug
 * 321436). Whisper tiny.en at 8-bit runs in WebAssembly, so it needs no WebGPU.
 */
export const VOICE_MODEL_ID = 'onnx-community/whisper-tiny.en';
export const VOICE_MODEL_DTYPE = 'q8';

/** Bytes of the 8-bit encoder, decoder and tokenizer files, which the progress events measure. */
export const VOICE_MODEL_DOWNLOAD_BYTES = 45_100_000;
/** What the first use fetches in all, as the player is told: those files plus the 5.5 MB runtime. */
export const VOICE_MODEL_DOWNLOAD_MB = 50;

/**
 * transformers.js loaded on demand, pinned to one release so a CDN update can never change the
 * code that handles microphone audio. The package ships a bundled ONNX runtime only in this file.
 */
export const VOICE_LIBRARY_URL =
  'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';

/** Cache API store transformers.js keeps downloaded model files in. */
export const VOICE_MODEL_CACHE_NAME = 'transformers-cache';
/** Files that must be cached before the model counts as already downloaded. */
export const VOICE_MODEL_REQUIRED_FILES: readonly string[] = [
  'encoder_model_quantized.onnx',
  'decoder_model_merged_quantized.onnx',
];

/** Whisper reads 16 kHz mono audio. */
export const VOICE_SAMPLE_RATE = 16_000;
/** Whisper reads 30 s windows and loses the tail of a longer clip, so a take stops well before. */
export const VOICE_MAX_TAKE_SECONDS = 20;
/** Shorter takes are taps, not speech. */
export const VOICE_MIN_TAKE_SECONDS = 0.3;
/** Peak amplitude (about -46 dBFS) below which the microphone delivered nothing usable. */
export const VOICE_SILENCE_PEAK = 0.005;
