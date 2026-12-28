import { useEffect, useRef, useState } from 'react';
import { appendVoiceDebugLog, quoteVoiceTranscript } from '@/lib/voiceDebugLog';
import type { OnDeviceVoiceStatus } from './onDeviceVoiceTypes';
import { SpeechSessionController, type SpeechRecognitionPhase } from './speechSessionController';
import { getRecognitionConstructor } from './speechRecognitionApi';

export type { SpeechRecognitionPhase };

export interface UseSpeechRecognitionOptions {
  /** Called once with the final transcript of an utterance, ready for the normal chat pipeline. */
  readonly onFinalTranscript?: (text: string) => void;
  /** BCP-47 language tag for recognition. Defaults to `en-US` (StarBot commands are English). */
  readonly lang?: string;
}

/** Monotonic hook-instance counter: a remounted composer is a new `hookN`, never a stealth reuse. */
let nextHookInstanceId = 1;

/** Voice logging must never break a tap handler or recognition callback. */
function logVoice(text: string): void {
  try {
    appendVoiceDebugLog(text);
  } catch {
    // Diagnostic only; losing a line beats losing the session.
  }
}

export interface SpeechRecognitionControl {
  /** True when the browser exposes `SpeechRecognition` / `webkitSpeechRecognition`. */
  readonly isSupported: boolean;
  readonly isListening: boolean;
  /** Starting (start requested, `onstart` pending), listening, stopping, or idle. */
  readonly speechState: SpeechRecognitionPhase;
  readonly isStarting: boolean;
  readonly isStopping: boolean;
  /** Live interim (not yet final) transcript of the current utterance. */
  readonly interimTranscript: string;
  /** Player-friendly message for the last speech error, or null. */
  readonly error: string | null;
  /** Raw Web Speech error code (`not-allowed`, `no-speech`, …) for the last error, or null. */
  readonly errorCode: string | null;
  readonly startListening: () => void;
  readonly stopListening: () => void;
  readonly toggleListening: () => void;
  /** Clears the last error (e.g. when the player switches back to voice and retries). */
  readonly clearError: () => void;
  /** Present only when recognition runs on the device, with its download and recognizing stages. */
  readonly onDevice?: OnDeviceVoiceStatus;
}

/**
 * Push-to-talk over the native Web Speech API: one tap starts a single
 * utterance (`continuous = false`, so mobile Safari does not stall on a held
 * audio session), interim results stream in for a live preview, and the final
 * transcript is handed to `onFinalTranscript` exactly once. The transcript is
 * plain text for the caller — it goes through the same chat pipeline as typed
 * input, so confirmation gates and fog-of-war rules apply unchanged.
 *
 * Reliability: mobile Safari may never fire `onstart`/`onend` for a session, and
 * a `stop()` during start-up may be ignored; the session controller
 * (`speechSessionController.ts`) bounds every such wait with a watchdog and
 * aborts, so the composer can never wedge in a phantom "listening" state.
 * Every Web Speech operation is traced to the Debug log's Voice API filter.
 */
export function useSpeechRecognition(
  options: UseSpeechRecognitionOptions = {}
): SpeechRecognitionControl {
  const { lang = 'en-US' } = options;
  const [mountedLang] = useState(() => lang);
  const [isSupported] = useState<boolean>(() => getRecognitionConstructor() !== null);
  const [speechState, setSpeechState] = useState<SpeechRecognitionPhase>('idle');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const onFinalLatestRef = useRef(options.onFinalTranscript);
  useEffect(() => {
    onFinalLatestRef.current = options.onFinalTranscript;
  });
  const [hookInstanceId] = useState(() => {
    const id = nextHookInstanceId;
    nextHookInstanceId += 1;
    return id;
  });
  const hookTag = `hook${String(hookInstanceId)}`;
  const controllerRef = useRef<SpeechSessionController | null>(null);
  const getController = (): SpeechSessionController => {
    controllerRef.current ??= new SpeechSessionController(
      {
        onPhase: setSpeechState,
        onInterim: setInterimTranscript,
        onError: (code, message) => {
          setErrorCode(code);
          setError(message);
        },
        onFinal: (text) => {
          const handler = onFinalLatestRef.current;
          const accepted = handler !== undefined && text.trim() !== '';
          logVoice(
            `${hookTag} submit handoff accepted=${String(accepted)} handler=${handler ? 'onFinalTranscript' : 'none'} textLen=${String(text.length)} ${quoteVoiceTranscript(text)}`
          );
          handler?.(text);
        },
      },
      hookTag
    );
    return controllerRef.current;
  };

  useEffect(() => {
    const found = getRecognitionConstructor();
    logVoice(
      `${hookTag} hook mounted support=${found ? found.kind : 'none'} lang=${mountedLang} userAgent=${navigator.userAgent}`
    );
    return () => {
      const active = controllerRef.current?.hasActiveSession() ?? false;
      logVoice(
        `${hookTag} hook unmount/effect-cleanup activeSession=${String(active)} (dispose; controller logs sessionId/instanceId/phase and stopCalled/abortCalled)`
      );
      controllerRef.current?.dispose();
    };
  }, [hookTag, mountedLang]);

  /** Snapshot logged on every control call, so a tap can be matched to the phase it arrived in. */
  const stateSnapshot = (): string =>
    `${hookTag} isSupported=${String(isSupported)} isListening=${String(speechState === 'starting' || speechState === 'listening')} phase=${speechState} interimLen=${String(interimTranscript.length)} interim=${quoteVoiceTranscript(interimTranscript)} errorCode=${errorCode ?? 'null'} error=${error ?? 'null'}`;

  /** Tap entry line: lang + constructor presence + that the call is synchronous on the gesture. */
  const tapSnapshot = (): string => {
    const found = getRecognitionConstructor();
    return `${stateSnapshot()} lang=${lang} ctor=${found ? found.kind : 'none'} syncOnGesture=true`;
  };

  const clearError = (): void => {
    logVoice(
      `${stateSnapshot()} clearError invoked${errorCode !== null ? ` (was code=${errorCode})` : ''}`
    );
    setError(null);
    setErrorCode(null);
  };

  return {
    isSupported,
    isListening: speechState === 'starting' || speechState === 'listening',
    speechState,
    isStarting: speechState === 'starting',
    isStopping: speechState === 'stopping',
    interimTranscript,
    error,
    errorCode,
    startListening: () => {
      logVoice(`${tapSnapshot()} startListening invoked`);
      if (!isSupported) logVoice(`${hookTag} startListening guard=unsupported`);
      getController().start(lang);
    },
    stopListening: () => {
      logVoice(`${tapSnapshot()} stopListening invoked (syncOnGesture=true)`);
      getController().stop();
    },
    toggleListening: () => {
      logVoice(`${tapSnapshot()} toggleListening invoked`);
      getController().toggle(lang);
    },
    clearError,
  };
}
