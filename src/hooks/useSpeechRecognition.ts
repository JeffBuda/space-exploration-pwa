import { useEffect, useRef, useState } from 'react';

/**
 * Minimal structural view of the Web Speech API (`SpeechRecognition` /
 * `webkitSpeechRecognition`), which TypeScript's DOM lib does not declare a
 * constructor for. Only the members this hook configures and observes.
 */
interface RecognitionAlternativeLike {
  readonly transcript: string;
}
interface RecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  item(index: number): RecognitionAlternativeLike;
  [index: number]: RecognitionAlternativeLike;
}
interface RecognitionResultListLike {
  readonly length: number;
  item(index: number): RecognitionResultLike;
  [index: number]: RecognitionResultLike;
}
interface RecognitionResultEventLike {
  readonly resultIndex: number;
  readonly results: RecognitionResultListLike;
}
interface RecognitionErrorEventLike {
  readonly error: string;
}
interface RecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: RecognitionResultEventLike) => void) | null;
  onerror: ((event: RecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type RecognitionConstructor = new () => RecognitionLike;

declare global {
  interface Window {
    /** Standard Web Speech constructor (absent from TS's DOM lib); guarded by feature detection. */
    SpeechRecognition?: RecognitionConstructor;
    /** Safari/Chrome prefixed twin of `SpeechRecognition`. */
    webkitSpeechRecognition?: RecognitionConstructor;
  }
}

function getRecognitionConstructor(): RecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const ctor = window.SpeechRecognition ?? window.webkitSpeechRecognition;
  return typeof ctor === 'function' ? ctor : null;
}

/** Player-friendly copy per Web Speech error code; `aborted` is a user stop, never an error. */
const ERROR_MESSAGES: Readonly<Record<string, string>> = {
  'not-allowed':
    'Microphone access was denied. Allow the microphone, or type your command instead.',
  'service-not-allowed': 'Voice recognition is unavailable right now — type your command instead.',
  'audio-capture': 'No microphone was found. Type your command instead.',
  'no-speech': 'I didn’t hear anything — tap the microphone and try again.',
  network: 'Voice recognition needs a connection right now. Type your command instead.',
  'language-not-supported': 'That language isn’t supported for voice commands. Type it instead.',
};
const FALLBACK_ERROR = 'Voice input hit a problem. Type your command instead.';

export interface UseSpeechRecognitionOptions {
  /** Called once with the final transcript of an utterance, ready for the normal chat pipeline. */
  readonly onFinalTranscript?: (text: string) => void;
  /** BCP-47 language tag for recognition. Defaults to `en-US` (StarBot commands are English). */
  readonly lang?: string;
}

export interface SpeechRecognitionControl {
  /** True when the browser exposes `SpeechRecognition` / `webkitSpeechRecognition`. */
  readonly isSupported: boolean;
  readonly isListening: boolean;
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
}

/**
 * Push-to-talk over the native Web Speech API: one tap starts a single
 * utterance (`continuous = false`, so mobile Safari does not stall on a held
 * audio session), interim results stream in for a live preview, and the final
 * transcript is handed to `onFinalTranscript` exactly once. The transcript is
 * plain text for the caller — it goes through the same chat pipeline as typed
 * input, so confirmation gates and fog-of-war rules apply unchanged.
 */
export function useSpeechRecognition(
  options: UseSpeechRecognitionOptions = {}
): SpeechRecognitionControl {
  const { lang = 'en-US' } = options;
  const [isSupported] = useState<boolean>(() => getRecognitionConstructor() !== null);
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const recognitionRef = useRef<RecognitionLike | null>(null);
  const submittedRef = useRef(false);
  const onFinalRef = useRef(options.onFinalTranscript);
  useEffect(() => {
    onFinalRef.current = options.onFinalTranscript;
  });

  const stopListening = (): void => {
    const recognition = recognitionRef.current;
    if (!recognition) return;
    try {
      recognition.stop();
    } catch {
      // Already stopped by the browser; `onend` resets state either way.
    }
    setIsListening(false);
  };

  const startListening = (): void => {
    if (recognitionRef.current) return;
    const Ctor = getRecognitionConstructor();
    if (!Ctor) return;
    setError(null);
    setErrorCode(null);
    setInterimTranscript('');
    submittedRef.current = false;
    const recognition = new Ctor();
    recognition.lang = lang;
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;
    recognition.onstart = () => setIsListening(true);
    recognition.onresult = (event) => {
      let interim = '';
      let finalText = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results.item(i);
        const transcript = result.item(0).transcript;
        if (result.isFinal) finalText += transcript;
        else interim += transcript;
      }
      setInterimTranscript(interim);
      const text = finalText.trim();
      if (text !== '' && !submittedRef.current) {
        submittedRef.current = true;
        onFinalRef.current?.(text);
      }
    };
    recognition.onerror = (event) => {
      setIsListening(false);
      if (event.error !== 'aborted') {
        setErrorCode(event.error);
        setError(ERROR_MESSAGES[event.error] ?? FALLBACK_ERROR);
      }
    };
    recognition.onend = () => {
      if (recognitionRef.current === recognition) recognitionRef.current = null;
      setIsListening(false);
      setInterimTranscript('');
    };
    recognitionRef.current = recognition;
    try {
      recognition.start();
      setIsListening(true);
    } catch {
      recognitionRef.current = null;
      setIsListening(false);
      setErrorCode('start-failed');
      setError(FALLBACK_ERROR);
    }
  };

  const clearError = (): void => {
    setError(null);
    setErrorCode(null);
  };

  useEffect(
    () => () => {
      const recognition = recognitionRef.current;
      recognitionRef.current = null;
      if (!recognition) return;
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      recognition.onstart = null;
      try {
        recognition.abort();
      } catch {
        // The session is already gone; nothing to clean up.
      }
    },
    []
  );

  return {
    isSupported,
    isListening,
    interimTranscript,
    error,
    errorCode,
    startListening,
    stopListening,
    toggleListening: () => (isListening ? stopListening() : startListening()),
    clearError,
  };
}
