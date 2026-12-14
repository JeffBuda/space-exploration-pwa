import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSpeechRecognition } from './useSpeechRecognition';

import {
  latestMockSpeechRecognition,
  resetMockSpeechRecognition,
  MockSpeechRecognition as MockRecognition,
} from '@/test/mockSpeechRecognition';
import { clearDebugLog, getDebugLog } from '@/lib/debugLog';

function active(): MockRecognition {
  return latestMockSpeechRecognition();
}

beforeEach(() => {
  resetMockSpeechRecognition();
  clearDebugLog();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function voiceLogText(): string {
  return getDebugLog()
    .filter((entry) => entry.label === 'voice-api')
    .map((entry) => entry.text)
    .join('\n');
}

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

describe('useSpeechRecognition observability and stuck-session recovery', () => {
  beforeEach(() => {
    vi.stubGlobal('SpeechRecognition', MockRecognition);
  });

  it('traces mount, start, interim, final submission, stop and end to the voice log', () => {
    const onFinal = vi.fn();
    const { result } = renderHook(() => useSpeechRecognition({ onFinalTranscript: onFinal }));
    act(() => result.current.startListening());
    const recognition = active();
    act(() => recognition.emitInterim('select kep'));
    act(() => recognition.emitFinal('select kepler'));
    act(() => result.current.stopListening());
    const log = voiceLogText();
    expect(log).toMatch(/hook mounted support=SpeechRecognition/);
    expect(log).toMatch(/s1 start requested ctor=SpeechRecognition lang=en-US/);
    expect(log).toMatch(/s1 calling start\(\)/);
    expect(log).toMatch(/s1 onstart after/);
    expect(log).toMatch(/s1 interim .*select kep/);
    expect(log).toMatch(/s1 final transcript "select kepler" confidence=-; submitting to chat/);
    expect(log).toMatch(/s1 stop requested \(phase=listening\); calling stop\(\)/);
    expect(log).toMatch(/s1 onend duration=/);
    const voiceEntries = getDebugLog().filter((e) => e.label === 'voice-api');
    expect(voiceEntries.every((e) => e.category === 'voice')).toBe(true);
  });

  it('aborts and resets when onstart never fires (slow/stalled first load)', () => {
    vi.useFakeTimers();
    class SilentStart extends MockRecognition {
      start(): void {
        this.started = true;
      }
    }
    vi.stubGlobal('SpeechRecognition', SilentStart);
    const { result } = renderHook(() => useSpeechRecognition());
    act(() => result.current.startListening());
    expect(result.current.speechState).toBe('starting');
    expect(result.current.isStarting).toBe(true);
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(active().aborted).toBe(true);
    expect(result.current.isListening).toBe(false);
    expect(result.current.speechState).toBe('idle');
    expect(result.current.errorCode).toBe('start-timeout');
    expect(voiceLogText()).toMatch(/start watchdog: onstart not fired within 10000ms/);
    act(() => result.current.startListening());
    expect(MockRecognition.instances).toHaveLength(2);
  });

  it('escalates a stop whose onend never fires to abort(), then accepts a new start', () => {
    vi.useFakeTimers();
    class HangingStop extends MockRecognition {
      stop(): void {
        this.stopped = true;
      }
    }
    vi.stubGlobal('SpeechRecognition', HangingStop);
    const { result } = renderHook(() => useSpeechRecognition());
    act(() => result.current.startListening());
    act(() => result.current.stopListening());
    expect(result.current.speechState).toBe('stopping');
    expect(result.current.isStopping).toBe(true);
    act(() => {
      vi.advanceTimersByTime(2_500);
    });
    expect(active().aborted).toBe(true);
    expect(result.current.speechState).toBe('idle');
    expect(voiceLogText()).toMatch(/stop escalation: onend not fired within 2500ms/);
    act(() => result.current.startListening());
    expect(MockRecognition.instances).toHaveLength(2);
    expect(result.current.isListening).toBe(true);
  });

  it('forces abort immediately on a second stop tap while stopping', () => {
    vi.useFakeTimers();
    class HangingStop extends MockRecognition {
      stop(): void {
        this.stopped = true;
      }
    }
    vi.stubGlobal('SpeechRecognition', HangingStop);
    const { result } = renderHook(() => useSpeechRecognition());
    act(() => result.current.toggleListening());
    act(() => result.current.toggleListening());
    expect(result.current.speechState).toBe('stopping');
    act(() => result.current.toggleListening());
    expect(active().aborted).toBe(true);
    expect(result.current.speechState).toBe('idle');
    expect(voiceLogText()).toMatch(/second stop while stopping; aborting now/);
  });

  it('recovers from an error whose onend never follows: next start aborts the zombie', () => {
    const { result } = renderHook(() => useSpeechRecognition());
    act(() => result.current.startListening());
    const first = active();
    act(() => first.emitErrorOnly('no-speech'));
    expect(result.current.isListening).toBe(false);
    expect(result.current.errorCode).toBe('no-speech');
    act(() => result.current.startListening());
    expect(first.aborted).toBe(true);
    expect(MockRecognition.instances).toHaveLength(2);
    expect(result.current.errorCode).toBeNull();
    expect(voiceLogText()).toMatch(/previous session is error; aborting it first/);
  });

  it('aborts and resets when stop() throws instead of wedging in stopping', () => {
    class ThrowingStop extends MockRecognition {
      stop(): void {
        throw new Error('InvalidStateError: recognition has not started');
      }
    }
    vi.stubGlobal('SpeechRecognition', ThrowingStop);
    const { result } = renderHook(() => useSpeechRecognition());
    act(() => result.current.startListening());
    act(() => result.current.stopListening());
    expect(active().aborted).toBe(true);
    expect(result.current.isListening).toBe(false);
    expect(result.current.speechState).toBe('idle');
    expect(voiceLogText()).toMatch(/stop\(\) threw Error: InvalidStateError/);
  });

  it('logs a throwing constructor and reports start-failed', () => {
    class ThrowingCtor extends MockRecognition {
      constructor() {
        super();
        throw new Error('speech service unavailable');
      }
    }
    vi.stubGlobal('SpeechRecognition', ThrowingCtor);
    const { result } = renderHook(() => useSpeechRecognition());
    act(() => result.current.startListening());
    expect(result.current.errorCode).toBe('start-failed');
    expect(result.current.isListening).toBe(false);
    expect(voiceLogText()).toMatch(/constructor threw Error: speech service unavailable/);
  });

  it('survives a throwing onFinalTranscript callback and still ends cleanly', () => {
    const onFinal = vi.fn(() => {
      throw new Error('chat pipeline exploded');
    });
    const { result } = renderHook(() => useSpeechRecognition({ onFinalTranscript: onFinal }));
    act(() => result.current.startListening());
    expect(() => {
      act(() => active().emitFinal('help'));
    }).not.toThrow();
    expect(voiceLogText()).toMatch(/onFinal callback threw Error: chat pipeline exploded/);
    act(() => active().onend?.());
    expect(result.current.isListening).toBe(false);
  });

  it('ignores stale events from a superseded session', () => {
    const onFinal = vi.fn();
    const { result } = renderHook(() => useSpeechRecognition({ onFinalTranscript: onFinal }));
    act(() => result.current.startListening());
    const first = active();
    act(() => result.current.stopListening());
    act(() => result.current.startListening());
    const second = active();
    expect(second).not.toBe(first);
    act(() => first.emitFinal('stale words'));
    expect(onFinal).not.toHaveBeenCalled();
    expect(voiceLogText()).toMatch(/stale onresult ignored/);
    act(() => second.emitFinal('fresh words'));
    expect(onFinal).toHaveBeenCalledWith('fresh words');
  });

  it('traces audio/speech stage events and reports them on end', () => {
    const { result } = renderHook(() => useSpeechRecognition());
    act(() => result.current.startListening());
    const recognition = active();
    act(() => recognition.emitAudioStart());
    act(() => recognition.emitSpeechStart());
    act(() => recognition.emitSpeechEnd());
    act(() => recognition.emitAudioEnd());
    act(() => recognition.emitFinal('status', 0.975));
    act(() => recognition.onend?.());
    const log = voiceLogText();
    expect(log).toMatch(/s1 onaudiostart after/);
    expect(log).toMatch(/s1 onspeechstart after/);
    expect(log).toMatch(/s1 onspeechend after/);
    expect(log).toMatch(/s1 onaudioend after/);
    expect(log).toMatch(/final transcript "status" confidence=0\.975;/);
    expect(log).toMatch(/s1 onend duration=.* audio=true speech=true/);
  });

  it('aborts a session whose speech pipeline never engages (audio open, no speech, no results)', () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useSpeechRecognition());
    act(() => result.current.startListening());
    act(() => active().emitAudioStart());
    expect(result.current.speechState).toBe('listening');
    act(() => {
      vi.advanceTimersByTime(8_000);
    });
    expect(active().aborted).toBe(true);
    expect(result.current.speechState).toBe('idle');
    expect(result.current.errorCode).toBe('no-speech');
    expect(voiceLogText()).toMatch(
      /speech-start watchdog: audio open but no speech\/result in 8000ms audio=true/
    );
    // Fresh-instance retry is available immediately.
    act(() => result.current.startListening());
    expect(MockRecognition.instances).toHaveLength(2);
  });

  it('disarms the speech-start watchdog on onspeechstart', () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useSpeechRecognition());
    act(() => result.current.startListening());
    act(() => active().emitSpeechStart());
    act(() => {
      vi.advanceTimersByTime(20_000);
    });
    expect(active().aborted).toBe(false);
    expect(result.current.speechState).toBe('listening');
  });

  it('disarms the speech-start watchdog on the first result even without onspeechstart', () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useSpeechRecognition());
    act(() => result.current.startListening());
    act(() => active().emitInterim('hel'));
    act(() => {
      vi.advanceTimersByTime(20_000);
    });
    expect(active().aborted).toBe(false);
    expect(result.current.interimTranscript).toBe('hel');
  });

  it('logs stop requested with no active session instead of failing silently', () => {
    const { result } = renderHook(() => useSpeechRecognition());
    act(() => result.current.stopListening());
    expect(voiceLogText()).toMatch(/stop requested but no active voice session/);
  });
});
