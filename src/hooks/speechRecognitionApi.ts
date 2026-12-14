/**
 * Structural view of the Web Speech API surface the voice session uses. TypeScript's
 * DOM lib does not declare the constructors, so they are declared here and feature-
 * detected at runtime; nothing in this module touches a live recognition instance.
 */

/**
 * Minimal structural view of the Web Speech API (`SpeechRecognition` /
 * `webkitSpeechRecognition`), which TypeScript's DOM lib does not declare a
 * constructor for. Only the members this hook configures and observes.
 */
export interface RecognitionAlternativeLike {
  readonly transcript: string;
  /** Recognition confidence 0..1 where the browser reports it (absent in some engines). */
  readonly confidence?: number;
}
export interface RecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  item(index: number): RecognitionAlternativeLike;
  [index: number]: RecognitionAlternativeLike;
}
export interface RecognitionResultListLike {
  readonly length: number;
  item(index: number): RecognitionResultLike;
  [index: number]: RecognitionResultLike;
}
export interface RecognitionResultEventLike {
  readonly resultIndex: number;
  readonly results: RecognitionResultListLike;
}
export interface RecognitionErrorEventLike {
  readonly error: string;
}
export interface RecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onaudiostart: (() => void) | null;
  onaudioend: (() => void) | null;
  onspeechstart: (() => void) | null;
  onspeechend: (() => void) | null;
  onresult: ((event: RecognitionResultEventLike) => void) | null;
  onerror: ((event: RecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
export type RecognitionConstructor = new () => RecognitionLike;

declare global {
  interface Window {
    /** Standard Web Speech constructor (absent from TS's DOM lib); guarded by feature detection. */
    SpeechRecognition?: RecognitionConstructor;
    /** Safari/Chrome prefixed twin of `SpeechRecognition`. */
    webkitSpeechRecognition?: RecognitionConstructor;
  }
}

type RecognitionKind = 'SpeechRecognition' | 'webkitSpeechRecognition';

export function getRecognitionConstructor(): {
  ctor: RecognitionConstructor;
  kind: RecognitionKind;
} | null {
  if (typeof window === 'undefined') return null;
  if (typeof window.SpeechRecognition === 'function') {
    return { ctor: window.SpeechRecognition, kind: 'SpeechRecognition' };
  }
  if (typeof window.webkitSpeechRecognition === 'function') {
    return { ctor: window.webkitSpeechRecognition, kind: 'webkitSpeechRecognition' };
  }
  return null;
}

/** Audio/speech stage boundary events (the `on…` handler suffixes). */
export type RecognitionStage = 'audiostart' | 'audioend' | 'speechstart' | 'speechend';

/** UI-visible lifecycle of one utterance; `starting` covers the slow first-load gap before `onstart`. */
export type SpeechRecognitionPhase = 'idle' | 'starting' | 'listening' | 'stopping';

/** Player-friendly copy per Web Speech error code; `aborted` is a user stop, never an error. */
export const ERROR_MESSAGES: Readonly<Record<string, string>> = {
  'not-allowed':
    'Microphone access was denied. Allow the microphone, or type your command instead.',
  'service-not-allowed': 'Voice recognition is unavailable right now — type your command instead.',
  'audio-capture': 'No microphone was found. Type your command instead.',
  'no-speech': 'I didn’t hear anything — tap the microphone and try again.',
  network: 'Voice recognition needs a connection right now. Type your command instead.',
  'language-not-supported': 'That language isn’t supported for voice commands. Type it instead.',
  'start-timeout':
    'Voice took too long to start — tap the microphone to try again, or type your command.',
  'listen-timeout': 'I didn’t hear anything — tap the microphone and try again.',
};
export const FALLBACK_ERROR = 'Voice input hit a problem. Type your command instead.';

/**
 * Watchdog bounds, because mobile Safari can silently never fire `onstart`, `onspeechstart`
 * or `onend` (the stuck-recording failures these guard): every wait for a browser callback
 * has a deadline, after which the session is aborted and the UI reset.
 */
export const START_TIMEOUT_MS = 10_000;
export const SPEECH_START_TIMEOUT_MS = 8_000;
export const STOP_ESCALATION_MS = 2_500;
export const END_GRACE_MS = 2_000;
export const MAX_LISTEN_MS = 60_000;

/** UI callbacks the session controller drives; the hook mirrors them into React state. */
export interface SessionCallbacks {
  readonly onPhase: (phase: SpeechRecognitionPhase) => void;
  readonly onInterim: (text: string) => void;
  readonly onError: (errorCode: string | null, message: string | null) => void;
  readonly onFinal: (text: string) => void;
}

/** Internal session phase: `error` means the UI is idle but cleanup still awaits `onend`. */
export type SessionPhase = SpeechRecognitionPhase | 'error';

/** One in-flight recognition session and its watchdog timers. */
export interface ActiveSession {
  readonly id: number;
  readonly recognition: RecognitionLike;
  phase: SessionPhase;
  readonly startedAtMs: number;
  submitted: boolean;
  lastInterim: string;
  resultCount: number;
  audioStarted: boolean;
  speechStarted: boolean;
  timers: {
    startWatchdog: ReturnType<typeof setTimeout> | null;
    speechStartWatchdog: ReturnType<typeof setTimeout> | null;
    stopEscalation: ReturnType<typeof setTimeout> | null;
    endGrace: ReturnType<typeof setTimeout> | null;
    maxListen: ReturnType<typeof setTimeout> | null;
  };
}

/** Every handler property a session binds, for detaching them all on dispose. */
export const RECOGNITION_HANDLER_KEYS: readonly (keyof RecognitionLike)[] = [
  'onstart',
  'onaudiostart',
  'onaudioend',
  'onspeechstart',
  'onspeechend',
  'onresult',
  'onerror',
  'onend',
];

/** Every watchdog timer key, for clearing a finished session's timers in bulk. */
export const SESSION_TIMER_KEYS: readonly (keyof ActiveSession['timers'])[] = [
  'startWatchdog',
  'speechStartWatchdog',
  'stopEscalation',
  'endGrace',
  'maxListen',
];

/** Interim/final text and top-alternative confidence lifted from one result event. */
export interface ExtractedResultTexts {
  readonly interim: string;
  readonly finalText: string;
  readonly confidence: number | undefined;
}

/** Combine one result event's alternatives into interim/final text (throws on malformed events). */
export function extractResultTexts(event: RecognitionResultEventLike): ExtractedResultTexts {
  let interim = '';
  let finalText = '';
  let confidence: number | undefined;
  for (let i = event.resultIndex; i < event.results.length; i += 1) {
    const result = event.results.item(i);
    const alternative = result.item(0);
    confidence = alternative.confidence;
    if (result.isFinal) finalText += alternative.transcript;
    else interim += alternative.transcript;
  }
  return { interim, finalText, confidence };
}

/** A fresh, all-disarmed timer set for a new session. */
export function emptySessionTimers(): ActiveSession['timers'] {
  return {
    startWatchdog: null,
    speechStartWatchdog: null,
    stopEscalation: null,
    endGrace: null,
    maxListen: null,
  };
}
