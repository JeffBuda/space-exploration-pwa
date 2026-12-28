import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWhisperModel, type SpeechLibrary } from './onDeviceWhisperModel';

function library(recognizer = vi.fn(() => Promise.resolve({ text: ' buy iron ' }))) {
  const pipeline = vi.fn(
    (_task: string, _model: string, options: { progress_callback: (e: unknown) => void }) => {
      options.progress_callback({
        status: 'progress',
        file: 'encoder_model_quantized.onnx',
        loaded: 4_510_000,
      });
      options.progress_callback({ status: 'ready' });
      return Promise.resolve(recognizer);
    }
  );
  const lib: SpeechLibrary = { pipeline };
  return { lib, pipeline, recognizer };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('createWhisperModel', () => {
  it('loads Whisper tiny.en at 8 bits in WebAssembly and reports progress', async () => {
    const { lib, pipeline } = library();
    const onProgress = vi.fn();
    const model = createWhisperModel({ importLibrary: () => Promise.resolve(lib) });
    await model.load(onProgress);
    expect(pipeline).toHaveBeenCalledWith(
      'automatic-speech-recognition',
      'onnx-community/whisper-tiny.en',
      expect.objectContaining({ device: 'wasm', dtype: 'q8' })
    );
    expect(onProgress).toHaveBeenCalledTimes(1);
    expect(onProgress.mock.calls[0]?.[0]).toBeCloseTo(0.1, 2);
  });

  it('recognizes audio and returns the raw text', async () => {
    const { lib, recognizer } = library();
    const model = createWhisperModel({ importLibrary: () => Promise.resolve(lib) });
    await model.load(vi.fn());
    const audio = new Float32Array(16_000);
    await expect(model.transcribe(audio)).resolves.toBe(' buy iron ');
    expect(recognizer).toHaveBeenCalledWith(audio, {});
  });

  it('refuses to recognize before the model is loaded', async () => {
    const model = createWhisperModel({ importLibrary: () => Promise.resolve(library().lib) });
    await expect(model.transcribe(new Float32Array(1))).rejects.toThrow('not loaded');
  });

  it('passes on a library that cannot be fetched', async () => {
    const model = createWhisperModel({ importLibrary: () => Promise.reject(new Error('offline')) });
    await expect(model.load(vi.fn())).rejects.toThrow('offline');
  });

  it('uses the supplied cache probe', async () => {
    const isCached = vi.fn(() => Promise.resolve(true));
    const model = createWhisperModel({ isCached });
    await expect(model.isCached()).resolves.toBe(true);
  });
});

function stubCaches(urls: readonly string[]): void {
  const cache = { keys: () => Promise.resolve(urls.map((url) => ({ url }))) };
  vi.stubGlobal('caches', { open: () => Promise.resolve(cache) });
}

const MODEL = 'https://huggingface.co/onnx-community/whisper-tiny.en/resolve/main/onnx/';

describe('the default model cache probe', () => {
  it('is true once both model files are stored', async () => {
    stubCaches([
      `${MODEL}encoder_model_quantized.onnx`,
      `${MODEL}decoder_model_merged_quantized.onnx`,
    ]);
    await expect(createWhisperModel().isCached()).resolves.toBe(true);
  });

  it('is false while a model file is missing, or belongs to another model', async () => {
    stubCaches([`${MODEL}encoder_model_quantized.onnx`]);
    await expect(createWhisperModel().isCached()).resolves.toBe(false);
    stubCaches([
      'https://huggingface.co/onnx-community/moonshine-tiny-ONNX/resolve/main/onnx/encoder_model_quantized.onnx',
      'https://huggingface.co/onnx-community/moonshine-tiny-ONNX/resolve/main/onnx/decoder_model_merged_quantized.onnx',
    ]);
    await expect(createWhisperModel().isCached()).resolves.toBe(false);
  });

  it('is false where the Cache API does not exist', async () => {
    vi.stubGlobal('caches', undefined);
    await expect(createWhisperModel().isCached()).resolves.toBe(false);
  });
});
