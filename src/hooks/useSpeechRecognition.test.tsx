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
    const log = voiceLogText();
    expect(log).toMatch(/hook mounted support=SpeechRecognition/);
    expect(log).toMatch(/s1 start requested ctor=SpeechRecognition lang=en-US/);
    expect(log).toMatch(/s1 calling start\(\)/);
    expect(log).toMatch(/s1 start\(\) returned/);
    expect(log).toMatch(/s1 onstart after/);
    expect(log).toMatch(/s1 interim .*select kep/);
    expect(log).toMatch(/s1 final transcript "select kepler"; submitting to chat/);
    // The accepted final stops the session itself; the mock's stop() fires onend sync.
    expect(log).toMatch(
      /s1 stop requested source=final-result \(phase=listening\); calling stop\(\)/
    );
    expect(log).toMatch(/s1 calling stop\(\) source=final-result/);
    expect(log).toMatch(/s1 onend duration=/);
    expect(result.current.isListening).toBe(false);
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
    expect(voiceLogText()).toMatch(/start watchdog fired: onstart not fired within 10000ms/);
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
    expect(voiceLogText()).toMatch(/stop escalation fired: onend not fired within 2500ms/);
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

  it('recovers from an error whose onend never follows: next start cleans up without abort()', () => {
    const { result } = renderHook(() => useSpeechRecognition());
    act(() => result.current.startListening());
    const first = active();
    act(() => first.emitErrorOnly('no-speech'));
    expect(result.current.isListening).toBe(false);
    expect(result.current.errorCode).toBe('no-speech');
    act(() => result.current.startListening());
    // Errored instance is dropped (timers cleared, handlers detached) without abort().
    expect(first.aborted).toBe(false);
    expect(first.onresult).toBeNull();
    expect(first.onerror).toBeNull();
    expect(MockRecognition.instances).toHaveLength(2);
    expect(result.current.errorCode).toBeNull();
    expect(result.current.isListening).toBe(true);
    expect(voiceLogText()).toMatch(
      /previous session is error; cleaning up without abort\(\) first/
    );
    expect(voiceLogText()).toMatch(/cleanup without abort \(superseded by new start\)/);
  });

  it('second start after onerror does not wedge when abort() on the errored instance would throw', () => {
    class AbortThrows extends MockRecognition {
      abort(): void {
        this.aborted = true;
        throw new Error('InvalidStateError: already errored');
      }
    }
    vi.stubGlobal('SpeechRecognition', AbortThrows);
    const { result } = renderHook(() => useSpeechRecognition());
    act(() => result.current.startListening());
    const first = active();
    act(() => first.emitErrorOnly('network'));
    expect(result.current.errorCode).toBe('network');
    expect(() => {
      act(() => result.current.startListening());
    }).not.toThrow();
    expect(first.aborted).toBe(false);
    expect(MockRecognition.instances).toHaveLength(2);
    expect(result.current.isListening).toBe(true);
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
    expect(voiceLogText()).toMatch(/stop\(\) threw source=user-tap Error: InvalidStateError/);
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
    // finish() detached the superseded instance's handlers: nothing left to fire.
    expect(first.onresult).toBeNull();
    act(() => second.emitFinal('fresh words'));
    expect(onFinal).toHaveBeenCalledWith('fresh words');
  });

  it('detaches handlers at finish, so a superseded instance can no longer deliver results', () => {
    const onFinal = vi.fn();
    const { result } = renderHook(() => useSpeechRecognition({ onFinalTranscript: onFinal }));
    act(() => result.current.startListening());
    const first = active();
    act(() => result.current.stopListening());
    expect(first.onresult).toBeNull();
    act(() => result.current.startListening());
    act(() => first.emitFinal('stale words'));
    expect(onFinal).not.toHaveBeenCalled();
  });

  it('logs stop requested with no active session instead of failing silently', () => {
    const { result } = renderHook(() => useSpeechRecognition());
    act(() => result.current.stopListening());
    expect(voiceLogText()).toMatch(/stop requested but no active voice session/);
  });

  it('traces per-instance ids, the audio/speech lifecycle, confidence and error messages', () => {
    const { result } = renderHook(() => useSpeechRecognition());
    act(() => result.current.startListening());
    const first = active();
    act(() => {
      first.emitAudioStart();
      first.emitSpeechStart();
      first.emitInterim('select kep', 0.42);
      first.emitSpeechEnd();
      first.emitAudioEnd();
      first.emitNoMatch();
    });
    act(() => first.emitErrorOnly('network', 'connection lost'));
    act(() => first.onend?.());
    act(() => result.current.startListening());
    const log = voiceLogText();
    expect(log).toMatch(
      /s1 start requested ctor=SpeechRecognition .*inst=inst1 new-instance reused=false/
    );
    expect(log).toMatch(/s1 constructor inst=inst1 created=true reused=false/);
    expect(log).toMatch(/s1 onaudiostart inst=inst1 t\+\d+ms sinceOnstart=\d+ms phase=listening/);
    expect(log).toMatch(/s1 onspeechstart inst=inst1/);
    expect(log).toMatch(/s1 onspeechend inst=inst1/);
    expect(log).toMatch(/s1 onaudioend inst=inst1/);
    expect(log).toMatch(/s1 onnomatch inst=inst1/);
    expect(log).toMatch(
      /s1 onresult resultIndex=0 results=1 activeFinal=false confidence=0\.42 transcriptLen=10/
    );
    expect(log).toMatch(/s1 onerror code=network message="connection lost"/);
    expect(log).toMatch(
      /s1 onend .*durationMs=\d+ .*resultsCount=1 submitted=false finalPhase=idle/
    );
    expect(log).toMatch(/s2 start requested ctor=SpeechRecognition .*inst=inst2 new-instance/);
  });

  it('aborts a second-session stall (onstart fired, no speech ever arrives) and re-inits fresh', () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useSpeechRecognition());
    // Session 1 completes normally.
    act(() => result.current.startListening());
    act(() => active().emitFinal('status'));
    act(() => active().onend?.());
    // Session 2: onstart + onaudiostart fire (mock start), then silence — the s2 shape.
    act(() => result.current.startListening());
    const second = active();
    act(() => {
      second.emitAudioStart();
    });
    expect(result.current.speechState).toBe('listening');
    act(() => {
      vi.advanceTimersByTime(12_000);
    });
    expect(second.aborted).toBe(true);
    expect(result.current.isListening).toBe(false);
    expect(result.current.errorCode).toBe('no-speech');
    expect(voiceLogText()).toMatch(
      /s2 stall watchdog fired: onstart fired but no speechstart\/result/
    );
    // Clean re-init: the next tap is a brand-new instance.
    act(() => result.current.startListening());
    expect(MockRecognition.instances).toHaveLength(3);
    expect(active()).not.toBe(second);
  });

  it('does not stall-abort a session where speech did start', () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useSpeechRecognition());
    act(() => result.current.startListening());
    act(() => {
      active().emitSpeechStart();
    });
    act(() => {
      vi.advanceTimersByTime(20_000);
    });
    expect(active().aborted).toBe(false);
    expect(result.current.speechState).toBe('listening');
  });

  it('logs seq numbers and the submit handoff acceptance', () => {
    const onFinal = vi.fn();
    const { result } = renderHook(() => useSpeechRecognition({ onFinalTranscript: onFinal }));
    act(() => result.current.startListening());
    act(() => active().emitFinal('select kepler'));
    const log = voiceLogText();
    expect(log).toMatch(/seq=\d+ .*hook\d+ submit handoff accepted=true handler=onFinalTranscript/);
    expect(log).toMatch(
      /seq=\d+ .*inst=inst1 t\+\d+ms sinceOnstart=\d+ms phase=listening listening=true sawSpeech=(true|false)/
    );
    expect(log).toMatch(/ hook=hook\d+$/m);
  });

  it('logs hook wrapper calls and unmount cleanup with the hook state snapshot', () => {
    const { result, unmount } = renderHook(() => useSpeechRecognition());
    act(() => result.current.toggleListening());
    act(() => result.current.toggleListening());
    unmount();
    const log = voiceLogText();
    expect(log).toMatch(/hook\d+ hook mounted support=SpeechRecognition/);
    expect(log).toMatch(/toggleListening invoked/);
    expect(log).toMatch(/isSupported=true isListening=(true|false) phase=(idle|listening)/);
    expect(log).toMatch(/hook unmount\/effect-cleanup activeSession=/);
    expect(log).toMatch(/lang=en-US ctor=SpeechRecognition syncOnGesture=true/);
  });

  it('stops cleanly after an accepted final: stopping phase, stop() called, escalation armed', () => {
    vi.useFakeTimers();
    class HangingStop extends MockRecognition {
      stop(): void {
        this.stopped = true;
      }
    }
    vi.stubGlobal('SpeechRecognition', HangingStop);
    const onFinal = vi.fn();
    const { result } = renderHook(() => useSpeechRecognition({ onFinalTranscript: onFinal }));
    act(() => result.current.startListening());
    const recognition = active();
    act(() => recognition.emitFinal('status'));
    expect(onFinal).toHaveBeenCalledWith('status');
    expect(recognition.stopped).toBe(true);
    expect(result.current.speechState).toBe('stopping');
    expect(result.current.isStopping).toBe(true);
    const logAfterFinal = voiceLogText();
    expect(logAfterFinal).toMatch(/stop requested source=final-result/);
    expect(logAfterFinal).toMatch(/calling stop\(\) source=final-result/);
    expect(logAfterFinal).toMatch(/stop\(\) returned source=final-result; stopEscalation armed/);
    expect(logAfterFinal).toMatch(/watchdog maxListen cleared early/);
    // A hung stop escalates to abort() after the bound, then the state resets.
    act(() => {
      vi.advanceTimersByTime(2_500);
    });
    expect(recognition.aborted).toBe(true);
    expect(result.current.speechState).toBe('idle');
    expect(voiceLogText()).toMatch(/stop escalation fired: onend not fired within 2500ms/);
  });

  it('a final followed by onend resets to idle and the next tap starts fresh', () => {
    vi.useFakeTimers();
    class HangingStop extends MockRecognition {
      stop(): void {
        this.stopped = true;
      }
    }
    vi.stubGlobal('SpeechRecognition', HangingStop);
    const { result } = renderHook(() => useSpeechRecognition());
    act(() => result.current.startListening());
    const first = active();
    act(() => first.emitFinal('go'));
    expect(result.current.speechState).toBe('stopping');
    act(() => first.onend?.());
    expect(result.current.speechState).toBe('idle');
    expect(result.current.isListening).toBe(false);
    expect(voiceLogText()).toMatch(/finish: session cleared to null, onPhase\('idle'\) emitted/);
    act(() => result.current.startListening());
    expect(MockRecognition.instances).toHaveLength(2);
    expect(result.current.isListening).toBe(true);
  });

  it('logs watchdog arm/clear, lifecycle elapsed since onstart, and error phase before/after', () => {
    const { result } = renderHook(() => useSpeechRecognition());
    act(() => result.current.startListening());
    const recognition = active();
    act(() => {
      recognition.emitAudioStart();
      recognition.emitSpeechStart();
    });
    act(() => recognition.emitErrorOnly('network', 'connection lost'));
    const log = voiceLogText();
    expect(log).toMatch(/watchdog startWatchdog armed timeout=10000ms/);
    expect(log).toMatch(/watchdog maxListen armed timeout=60000ms/);
    expect(log).toMatch(/watchdog stallWatchdog armed timeout=12000ms/);
    expect(log).toMatch(/watchdog startWatchdog cleared early/);
    expect(log).toMatch(/s1 onaudiostart .*sinceOnstart=\d+ms/);
    expect(log).toMatch(/s1 onerror code=network message="connection lost" phaseBefore=listening/);
    expect(log).toMatch(/onerror handled phaseBefore=listening phaseAfter=error endGrace=armed/);
    expect(log).toMatch(/watchdog endGrace armed after=onerror/);
    expect(log).toMatch(/watchdog stallWatchdog cleared early .*sawSpeech=true/);
  });

  it('dispose logs sessionId/instanceId/phase and aborts only an active session', () => {
    const { result, unmount } = renderHook(() => useSpeechRecognition());
    act(() => result.current.startListening());
    const recognition = active();
    unmount();
    expect(recognition.aborted).toBe(true);
    expect(voiceLogText()).toMatch(
      /dispose \(unmount\) sessionId=1 inst=inst1 phase=listening stopCalled=false abortCalled=true/
    );
  });

  it('dispose after onerror cleans up without abort()', () => {
    const { result, unmount } = renderHook(() => useSpeechRecognition());
    act(() => result.current.startListening());
    const recognition = active();
    act(() => recognition.emitErrorOnly('no-speech'));
    unmount();
    expect(recognition.aborted).toBe(false);
    expect(recognition.onresult).toBeNull();
    expect(voiceLogText()).toMatch(
      /dispose \(unmount\) sessionId=1 inst=inst1 phase=error stopCalled=false abortCalled=false/
    );
    expect(voiceLogText()).toMatch(/cleanup without abort \(dispose\)/);
  });
});
