import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSpeechRecognition } from './useSpeechRecognition';

import {
  latestMockSpeechRecognition,
  resetMockSpeechRecognition,
  MockSpeechRecognition as MockRecognition,
} from '@/test/mockSpeechRecognition';

function active(): MockRecognition {
  return latestMockSpeechRecognition();
}

beforeEach(() => {
  resetMockSpeechRecognition();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useSpeechRecognition support detection', () => {
  it('reports unsupported when neither constructor exists', () => {
    vi.stubGlobal('SpeechRecognition', undefined);
    vi.stubGlobal('webkitSpeechRecognition', undefined);
    const { result } = renderHook(() => useSpeechRecognition());
    expect(result.current.isSupported).toBe(false);
    act(() => result.current.startListening());
    expect(MockRecognition.instances).toHaveLength(0);
    expect(result.current.isListening).toBe(false);
  });

  it('reports supported via webkitSpeechRecognition alone', () => {
    vi.stubGlobal('webkitSpeechRecognition', MockRecognition);
    const { result } = renderHook(() => useSpeechRecognition());
    expect(result.current.isSupported).toBe(true);
  });
});

describe('useSpeechRecognition listening', () => {
  beforeEach(() => {
    vi.stubGlobal('SpeechRecognition', MockRecognition);
  });

  it('configures a single en-US utterance with interim results', () => {
    const { result } = renderHook(() => useSpeechRecognition());
    act(() => result.current.startListening());
    const recognition = active();
    expect(recognition.lang).toBe('en-US');
    expect(recognition.interimResults).toBe(true);
    expect(recognition.continuous).toBe(false);
    expect(recognition.maxAlternatives).toBe(1);
    expect(recognition.started).toBe(true);
    expect(result.current.isListening).toBe(true);
  });

  it('streams interim transcripts, submits the final once, and resets on end', () => {
    const onFinal = vi.fn();
    const { result } = renderHook(() => useSpeechRecognition({ onFinalTranscript: onFinal }));
    act(() => result.current.startListening());
    const recognition = active();
    act(() => recognition.emitInterim('what should'));
    expect(result.current.interimTranscript).toBe('what should');
    act(() => recognition.emitFinal('what should I do next'));
    expect(onFinal).toHaveBeenCalledTimes(1);
    expect(onFinal).toHaveBeenCalledWith('what should I do next');
    // A repeated final in the same session must not double-submit.
    act(() => recognition.emitFinal('what should I do next'));
    expect(onFinal).toHaveBeenCalledTimes(1);
    act(() => recognition.onend?.());
    expect(result.current.isListening).toBe(false);
    expect(result.current.interimTranscript).toBe('');
  });

  it('routes the final transcript to the latest callback after a re-render', () => {
    const first = vi.fn();
    const second = vi.fn();
    const { result, rerender } = renderHook(
      ({ callback }: { callback: (text: string) => void }) =>
        useSpeechRecognition({ onFinalTranscript: callback }),
      { initialProps: { callback: first } }
    );
    act(() => result.current.startListening());
    rerender({ callback: second });
    act(() => active().emitFinal('status'));
    expect(second).toHaveBeenCalledWith('status');
    expect(first).not.toHaveBeenCalled();
  });

  it('ignores a second start while a session is active', () => {
    const { result } = renderHook(() => useSpeechRecognition());
    act(() => result.current.startListening());
    act(() => result.current.startListening());
    expect(MockRecognition.instances).toHaveLength(1);
  });

  it('toggles: stop ends listening through the recognition stop', () => {
    const { result } = renderHook(() => useSpeechRecognition());
    act(() => result.current.toggleListening());
    expect(result.current.isListening).toBe(true);
    act(() => result.current.toggleListening());
    expect(active().stopped).toBe(true);
    expect(result.current.isListening).toBe(false);
  });

  it('maps not-allowed to a permission message and keeps the raw code', () => {
    const { result } = renderHook(() => useSpeechRecognition());
    act(() => result.current.startListening());
    act(() => active().emitError('not-allowed'));
    expect(result.current.errorCode).toBe('not-allowed');
    expect(result.current.error).toMatch(/Microphone access was denied/);
    expect(result.current.isListening).toBe(false);
  });

  it('maps no-speech to a retry message', () => {
    const { result } = renderHook(() => useSpeechRecognition());
    act(() => result.current.startListening());
    act(() => active().emitError('no-speech'));
    expect(result.current.errorCode).toBe('no-speech');
    expect(result.current.error).toMatch(/didn’t hear anything/);
  });

  it('treats aborted as a silent user stop, not an error', () => {
    const { result } = renderHook(() => useSpeechRecognition());
    act(() => result.current.startListening());
    act(() => active().emitError('aborted'));
    expect(result.current.error).toBeNull();
    expect(result.current.errorCode).toBeNull();
    expect(result.current.isListening).toBe(false);
  });

  it('clears the error on the next start and via clearError', () => {
    const { result } = renderHook(() => useSpeechRecognition());
    act(() => result.current.startListening());
    act(() => active().emitError('no-speech'));
    expect(result.current.error).not.toBeNull();
    act(() => result.current.clearError());
    expect(result.current.error).toBeNull();
    act(() => result.current.startListening());
    act(() => active().emitError('network'));
    expect(result.current.errorCode).toBe('network');
    act(() => result.current.startListening());
    expect(result.current.error).toBeNull();
  });

  it('reports a generic error when start() throws', () => {
    class ThrowingRecognition extends MockRecognition {
      start(): void {
        throw new Error('cannot start');
      }
    }
    vi.stubGlobal('SpeechRecognition', ThrowingRecognition);
    const { result } = renderHook(() => useSpeechRecognition());
    act(() => result.current.startListening());
    expect(result.current.isListening).toBe(false);
    expect(result.current.errorCode).toBe('start-failed');
    expect(result.current.error).toMatch(/Voice input hit a problem/);
  });

  it('aborts the active recognition on unmount', () => {
    const { result, unmount } = renderHook(() => useSpeechRecognition());
    act(() => result.current.startListening());
    const recognition = active();
    unmount();
    expect(recognition.aborted).toBe(true);
    expect(recognition.onresult).toBeNull();
  });
});
