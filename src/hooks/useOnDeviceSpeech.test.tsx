import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { OnDeviceVoiceController } from './onDeviceVoiceController';
import type { MicTake } from './onDeviceVoiceTypes';
import { useOnDeviceSpeech } from './useOnDeviceSpeech';

const AUDIBLE = new Float32Array(16_000).fill(0.2);

/** Runs an action inside act and lets the promises it started finish. */
async function tap(action: () => void): Promise<void> {
  await act(() => {
    action();
    return Promise.resolve();
  });
}

function makeController(cached = true) {
  const take: MicTake = { stop: vi.fn(() => Promise.resolve(AUDIBLE)), cancel: vi.fn() };
  const model = {
    isCached: vi.fn(() => Promise.resolve(cached)),
    load: vi.fn<(onProgress: (fraction: number) => void) => Promise<void>>(() => Promise.resolve()),
    transcribe: vi.fn(() => Promise.resolve('status report')),
  };
  const controller = new OnDeviceVoiceController({
    capture: { begin: () => Promise.resolve(take) },
    model,
    supported: () => true,
    maxTakeMs: 20_000,
    log: vi.fn(),
  });
  return { controller, take, model };
}

describe('useOnDeviceSpeech', () => {
  it('starts idle and supported, with the on-device status attached', () => {
    const { controller } = makeController();
    const { result } = renderHook(() => useOnDeviceSpeech({ controller }));
    expect(result.current.isSupported).toBe(true);
    expect(result.current.speechState).toBe('idle');
    expect(result.current.isListening).toBe(false);
    expect(result.current.interimTranscript).toBe('');
    expect(result.current.onDevice?.stage).toBe('idle');
    expect(result.current.onDevice?.downloadMegabytes).toBe(50);
  });

  it('records a take and sends the text through the latest callback', async () => {
    const { controller } = makeController();
    const first = vi.fn();
    const second = vi.fn();
    const { result, rerender } = renderHook(
      ({ onFinalTranscript }) => useOnDeviceSpeech({ controller, onFinalTranscript }),
      { initialProps: { onFinalTranscript: first } }
    );
    await tap(() => result.current.toggleListening());
    expect(result.current.isListening).toBe(true);
    expect(result.current.speechState).toBe('listening');
    rerender({ onFinalTranscript: second });
    await tap(() => result.current.toggleListening());
    expect(result.current.speechState).toBe('idle');
    expect(second).toHaveBeenCalledWith('status report');
    expect(first).not.toHaveBeenCalled();
  });

  it('maps recognizing to the stopping phase', async () => {
    const { controller, model } = makeController();
    let finish: (text: string) => void = () => undefined;
    model.transcribe.mockImplementation(
      () =>
        new Promise<string>((resolve) => {
          finish = resolve;
        })
    );
    const { result } = renderHook(() => useOnDeviceSpeech({ controller }));
    await tap(() => result.current.startListening());
    await tap(() => result.current.stopListening());
    expect(result.current.isStopping).toBe(true);
    expect(result.current.speechState).toBe('stopping');
    expect(result.current.onDevice?.stage).toBe('transcribing');
    await tap(() => finish('go'));
    expect(result.current.isStopping).toBe(false);
  });

  it('offers the download first, and reports the player’s answer as an error code', async () => {
    const { controller } = makeController(false);
    const { result } = renderHook(() => useOnDeviceSpeech({ controller }));
    await tap(() => result.current.toggleListening());
    expect(result.current.onDevice?.stage).toBe('consent');
    act(() => {
      result.current.onDevice?.declineDownload();
    });
    expect(result.current.errorCode).toBe('download-declined');
    expect(result.current.error).toContain('50 MB');
    act(() => {
      result.current.clearError();
    });
    expect(result.current.error).toBeNull();
    expect(result.current.errorCode).toBeNull();
  });

  it('shows download progress and the ready note after consent', async () => {
    const { controller, model } = makeController(false);
    let finish: () => void = () => undefined;
    model.load.mockImplementation((onProgress: (fraction: number) => void) => {
      onProgress(0.5);
      return new Promise<void>((resolve) => {
        finish = resolve;
      });
    });
    const { result } = renderHook(() => useOnDeviceSpeech({ controller }));
    await tap(() => result.current.toggleListening());
    act(() => {
      result.current.onDevice?.confirmDownload();
    });
    expect(result.current.onDevice?.stage).toBe('downloading');
    expect(result.current.onDevice?.progress).toBe(0.5);
    await tap(finish);
    expect(result.current.onDevice?.notice).toContain('ready');
  });

  it('cancels an open take when the chat unmounts', async () => {
    const { controller, take } = makeController();
    const { result, unmount } = renderHook(() => useOnDeviceSpeech({ controller }));
    await tap(() => result.current.toggleListening());
    unmount();
    await tap(() => undefined);
    expect(take.cancel).toHaveBeenCalledTimes(1);
  });

  it('does not touch the model while disabled', async () => {
    const { controller, model } = makeController();
    const { result } = renderHook(() => useOnDeviceSpeech({ controller, enabled: false }));
    await tap(() => undefined);
    expect(model.isCached).not.toHaveBeenCalled();
    expect(result.current.onDevice?.stage).toBe('idle');
  });
});
