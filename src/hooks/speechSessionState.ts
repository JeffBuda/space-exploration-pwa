import type { RecognitionLike } from './speechRecognitionApi';

/** Player-friendly copy per Web Speech error code; `aborted` is a user stop, never an error. */
export const SPEECH_ERROR_MESSAGES: Readonly<Record<string, string>> = {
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

export const SPEECH_FALLBACK_ERROR = 'Voice input hit a problem. Type your command instead.';

/** UI-visible lifecycle of one utterance; `starting` covers the slow first-load gap before `onstart`. */
export type SpeechRecognitionPhase = 'idle' | 'starting' | 'listening' | 'stopping';

/**
 * Watchdog bounds, because mobile Safari can silently never fire `onstart`/`onend`
 * (the stuck-recording failure this guards): every wait for a browser callback has a
 * deadline, after which the session is aborted and the UI reset (see the controller).
 */
export const SPEECH_START_TIMEOUT_MS = 10_000;
/**
 * After `onstart`/`onaudiostart`, speech itself must begin within this long: the
 * second-time-around stall (both fired, then silence until the player taps stop and
 * gets `aborted`/`no-speech`) is aborted and reset here instead of hanging to the
 * 60s max-listen bound. The next tap starts a fresh instance.
 */
export const SPEECH_STALL_TIMEOUT_MS = 12_000;
export const SPEECH_STOP_ESCALATION_MS = 2_500;
export const SPEECH_END_GRACE_MS = 2_000;
export const SPEECH_MAX_LISTEN_MS = 60_000;

export interface SpeechSessionCallbacks {
  readonly onPhase: (phase: SpeechRecognitionPhase) => void;
  readonly onInterim: (text: string) => void;
  readonly onError: (errorCode: string | null, message: string | null) => void;
  readonly onFinal: (text: string) => void;
}

/** Audio/speech lifecycle handler names, wired in one loop so dispose clears the same set. */
export const SPEECH_LIFECYCLE_NAMES = [
  'onaudiostart',
  'onspeechstart',
  'onspeechend',
  'onaudioend',
  'onnomatch',
] as const;

/** Internal session phase: `error` means the UI is idle but cleanup still awaits `onend`. */
export type SpeechSessionPhase = SpeechRecognitionPhase | 'error';

/** Fresh `starting` session for one constructor instance (the controller arms its watchdogs next). */
export function createActiveSpeechSession(
  id: number,
  instanceId: number,
  recognition: RecognitionLike
): ActiveSpeechSession {
  return {
    id,
    instanceId,
    recognition,
    phase: 'starting',
    startedAtMs: Date.now(),
    submitted: false,
    lastInterim: '',
    resultCount: 0,
    sawSpeechActivity: false,
    errorCode: null,
    timers: {
      startWatchdog: null,
      stallWatchdog: null,
      stopEscalation: null,
      endGrace: null,
      maxListen: null,
    },
  };
}

/** Every watchdog timer key on a session, for cancel-all without a cast. */
export const SPEECH_TIMER_KEYS = [
  'startWatchdog',
  'stallWatchdog',
  'stopEscalation',
  'endGrace',
  'maxListen',
] as const;

export interface ActiveSpeechSession {
  readonly id: number;
  /** Monotonic per-constructor number (`inst1`, `inst2`, …): distinguishes a fresh instance from a reused one. */
  readonly instanceId: number;
  readonly recognition: RecognitionLike;
  phase: SpeechSessionPhase;
  readonly startedAtMs: number;
  submitted: boolean;
  lastInterim: string;
  resultCount: number;
  /** Set by the first `onspeechstart`/`onresult`: the stall watchdog watches for exactly this. */
  sawSpeechActivity: boolean;
  /** Last raw Web Speech error code for this session, for stamp lines; null until `onerror`. */
  errorCode: string | null;
  timers: {
    startWatchdog: ReturnType<typeof setTimeout> | null;
    stallWatchdog: ReturnType<typeof setTimeout> | null;
    stopEscalation: ReturnType<typeof setTimeout> | null;
    endGrace: ReturnType<typeof setTimeout> | null;
    maxListen: ReturnType<typeof setTimeout> | null;
  };
}
