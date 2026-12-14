import { formatUnknownError } from '@/lib/debugLog';
import { appendVoiceDebugLog, quoteVoiceTranscript } from '@/lib/voiceDebugLog';
import {
  getRecognitionConstructor,
  type RecognitionErrorEventLike,
  type RecognitionLike,
  type RecognitionResultEventLike,
} from './speechRecognitionApi';

/** Player-friendly copy per Web Speech error code; `aborted` is a user stop, never an error. */
const ERROR_MESSAGES: Readonly<Record<string, string>> = {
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
const FALLBACK_ERROR = 'Voice input hit a problem. Type your command instead.';

/** UI-visible lifecycle of one utterance; `starting` covers the slow first-load gap before `onstart`. */
export type SpeechRecognitionPhase = 'idle' | 'starting' | 'listening' | 'stopping';

/**
 * Watchdog bounds, because mobile Safari can silently never fire `onstart`/`onend`
 * (the stuck-recording failure this guards): every wait for a browser callback has a
 * deadline, after which the session is aborted and the UI reset (see the controller).
 */
const START_TIMEOUT_MS = 10_000;
const STOP_ESCALATION_MS = 2_500;
const END_GRACE_MS = 2_000;
const MAX_LISTEN_MS = 60_000;

interface SessionCallbacks {
  readonly onPhase: (phase: SpeechRecognitionPhase) => void;
  readonly onInterim: (text: string) => void;
  readonly onError: (errorCode: string | null, message: string | null) => void;
  readonly onFinal: (text: string) => void;
}

/** Internal session phase: `error` means the UI is idle but cleanup still awaits `onend`. */
type SessionPhase = SpeechRecognitionPhase | 'error';

interface ActiveSession {
  readonly id: number;
  readonly recognition: RecognitionLike;
  phase: SessionPhase;
  readonly startedAtMs: number;
  submitted: boolean;
  lastInterim: string;
  resultCount: number;
  timers: {
    startWatchdog: ReturnType<typeof setTimeout> | null;
    stopEscalation: ReturnType<typeof setTimeout> | null;
    endGrace: ReturnType<typeof setTimeout> | null;
    maxListen: ReturnType<typeof setTimeout> | null;
  };
}

/**
 * One recognition session at a time, behind watchdog timers and try/catch around every
 * Web Speech call: a browser that never fires `onstart`/`onend`, throws from `start()`/
 * `stop()`, or delivers a malformed result event can delay cleanup by at most one
 * watchdog bound, never wedge the composer. Every operation and browser callback is
 * written to the Voice API Debug log. Callbacks from a superseded session are ignored
 * (and logged as stale) so a late event cannot resurrect a finished session.
 */
export class SpeechSessionController {
  private session: ActiveSession | null = null;
  private nextId = 1;

  constructor(private readonly callbacks: SessionCallbacks) {}

  /** Log without ever letting the logger break a recognition callback. */
  private log(sessionId: number | null, text: string): void {
    try {
      appendVoiceDebugLog(sessionId === null ? text : `s${String(sessionId)} ${text}`);
    } catch {
      // The Debug log is diagnostic only; losing a line beats losing the session.
    }
  }

  private isCurrent(session: ActiveSession): boolean {
    return this.session === session;
  }

  private clearTimer(session: ActiveSession, key: keyof ActiveSession['timers']): void {
    const timer = session.timers[key];
    if (timer !== null) clearTimeout(timer);
    session.timers[key] = null;
  }

  private clearAllTimers(session: ActiveSession): void {
    this.clearTimer(session, 'startWatchdog');
    this.clearTimer(session, 'stopEscalation');
    this.clearTimer(session, 'endGrace');
    this.clearTimer(session, 'maxListen');
  }

  /** End the session: drop the instance, cancel watchdogs, and reset the UI to idle. */
  private finish(session: ActiveSession): void {
    if (!this.isCurrent(session)) return;
    this.clearAllTimers(session);
    this.session = null;
    session.phase = 'idle';
    this.callbacks.onPhase('idle');
    this.callbacks.onInterim('');
  }

  /** Abort forcibly (the escalation hatch when `stop()`/`onend` never lands) and finish. */
  private abortSession(session: ActiveSession, reason: string): void {
    this.log(session.id, `${reason}: calling abort()`);
    this.finish(session);
    try {
      session.recognition.abort();
    } catch (caught) {
      this.log(session.id, `abort() threw ${formatUnknownError(caught)}`);
    }
  }

  private armStartWatchdog(session: ActiveSession): void {
    session.timers.startWatchdog = setTimeout(() => {
      if (!this.isCurrent(session) || session.phase !== 'starting') return;
      this.log(
        session.id,
        `start watchdog: onstart not fired within ${String(START_TIMEOUT_MS)}ms; aborting`
      );
      this.callbacks.onError('start-timeout', ERROR_MESSAGES['start-timeout'] ?? FALLBACK_ERROR);
      this.abortSession(session, 'start watchdog');
    }, START_TIMEOUT_MS);
  }

  private armMaxListen(session: ActiveSession): void {
    session.timers.maxListen = setTimeout(() => {
      if (!this.isCurrent(session) || session.phase !== 'listening') return;
      this.log(
        session.id,
        `max-listen watchdog: still listening after ${String(MAX_LISTEN_MS)}ms; aborting`
      );
      this.callbacks.onError('listen-timeout', ERROR_MESSAGES['listen-timeout'] ?? FALLBACK_ERROR);
      this.abortSession(session, 'max-listen watchdog');
    }, MAX_LISTEN_MS);
  }

  private armStopEscalation(session: ActiveSession): void {
    session.timers.stopEscalation = setTimeout(() => {
      if (!this.isCurrent(session) || session.phase !== 'stopping') return;
      this.log(
        session.id,
        `stop escalation: onend not fired within ${String(STOP_ESCALATION_MS)}ms after stop(); aborting`
      );
      this.abortSession(session, 'stop escalation');
    }, STOP_ESCALATION_MS);
  }

  /** After `onerror`/a final result the spec promises `onend`; bound the wait for it. */
  private armEndGrace(session: ActiveSession, afterWhat: string): void {
    this.clearTimer(session, 'endGrace');
    session.timers.endGrace = setTimeout(() => {
      if (!this.isCurrent(session)) return;
      this.log(
        session.id,
        `end grace: onend never followed ${afterWhat} within ${String(END_GRACE_MS)}ms; aborting`
      );
      this.abortSession(session, 'end grace');
    }, END_GRACE_MS);
  }

  private handleStart(session: ActiveSession): void {
    if (!this.isCurrent(session)) {
      this.log(session.id, 'stale onstart ignored (session already superseded)');
      return;
    }
    this.clearTimer(session, 'startWatchdog');
    session.phase = 'listening';
    this.callbacks.onPhase('listening');
    this.log(session.id, `onstart after ${String(Date.now() - session.startedAtMs)}ms`);
  }

  private handleResult(session: ActiveSession, event: RecognitionResultEventLike): void {
    if (!this.isCurrent(session)) {
      this.log(session.id, 'stale onresult ignored (session already superseded)');
      return;
    }
    let interim = '';
    let finalText = '';
    try {
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results.item(i);
        const transcript = result.item(0).transcript;
        if (result.isFinal) finalText += transcript;
        else interim += transcript;
      }
    } catch (caught) {
      this.log(session.id, `onresult extraction threw ${formatUnknownError(caught)}`);
      return;
    }
    session.resultCount += event.results.length;
    if (interim !== session.lastInterim) {
      session.lastInterim = interim;
      this.log(
        session.id,
        `interim resultIndex=${String(event.resultIndex)} results=${String(event.results.length)} ${quoteVoiceTranscript(interim)}`
      );
    }
    this.callbacks.onInterim(interim);
    const text = finalText.trim();
    if (text === '') return;
    if (session.submitted) {
      this.log(session.id, `duplicate final suppressed ${quoteVoiceTranscript(text)}`);
      return;
    }
    session.submitted = true;
    this.log(session.id, `final transcript ${quoteVoiceTranscript(text)}; submitting to chat`);
    try {
      this.callbacks.onFinal(text);
    } catch (caught) {
      this.log(session.id, `onFinal callback threw ${formatUnknownError(caught)}`);
    }
    this.armEndGrace(session, 'a final result');
  }

  private handleError(session: ActiveSession, event: RecognitionErrorEventLike): void {
    if (!this.isCurrent(session)) {
      this.log(session.id, `stale onerror (${event.error}) ignored (session already superseded)`);
      return;
    }
    this.log(session.id, `onerror code=${event.error}`);
    this.clearTimer(session, 'startWatchdog');
    this.clearTimer(session, 'maxListen');
    session.phase = 'error';
    this.callbacks.onPhase('idle');
    if (event.error !== 'aborted') {
      this.callbacks.onError(event.error, ERROR_MESSAGES[event.error] ?? FALLBACK_ERROR);
    }
    this.armEndGrace(session, 'onerror');
  }

  private handleEnd(session: ActiveSession): void {
    if (!this.isCurrent(session)) {
      this.log(session.id, 'stale onend ignored (session already superseded)');
      return;
    }
    this.log(
      session.id,
      `onend duration=${String(Date.now() - session.startedAtMs)}ms results=${String(session.resultCount)} submitted=${String(session.submitted)}`
    );
    this.finish(session);
  }

  start(lang: string): void {
    const existing = this.session;
    if (existing && (existing.phase === 'starting' || existing.phase === 'listening')) {
      this.log(existing.id, `start requested while ${existing.phase}; ignored`);
      return;
    }
    if (existing) {
      this.log(
        existing.id,
        `start requested while previous session is ${existing.phase}; aborting it first`
      );
      this.abortSession(existing, 'superseded by new start');
    }
    const found = getRecognitionConstructor();
    if (!found) {
      this.log(null, 'start requested but Web Speech is unavailable (no constructor)');
      return;
    }
    const id = this.nextId;
    this.nextId += 1;
    this.log(
      id,
      `start requested ctor=${found.kind} lang=${lang} continuous=false interimResults=true maxAlternatives=1`
    );
    this.callbacks.onError(null, null);
    this.callbacks.onInterim('');
    let recognition: RecognitionLike;
    try {
      recognition = new found.ctor();
    } catch (caught) {
      this.log(id, `constructor threw ${formatUnknownError(caught)}`);
      this.callbacks.onError('start-failed', FALLBACK_ERROR);
      return;
    }
    const session: ActiveSession = {
      id,
      recognition,
      phase: 'starting',
      startedAtMs: Date.now(),
      submitted: false,
      lastInterim: '',
      resultCount: 0,
      timers: { startWatchdog: null, stopEscalation: null, endGrace: null, maxListen: null },
    };
    try {
      recognition.lang = lang;
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;
      recognition.onstart = () => {
        this.handleStart(session);
      };
      recognition.onresult = (event) => {
        this.handleResult(session, event);
      };
      recognition.onerror = (event) => {
        this.handleError(session, event);
      };
      recognition.onend = () => {
        this.handleEnd(session);
      };
    } catch (caught) {
      this.log(id, `configuration/handler assignment threw ${formatUnknownError(caught)}`);
      this.callbacks.onError('start-failed', FALLBACK_ERROR);
      return;
    }
    this.session = session;
    this.callbacks.onPhase('starting');
    this.armStartWatchdog(session);
    this.armMaxListen(session);
    this.log(id, 'calling start()');
    try {
      recognition.start();
    } catch (caught) {
      this.log(id, `start() threw ${formatUnknownError(caught)}`);
      this.finish(session);
      this.callbacks.onError('start-failed', FALLBACK_ERROR);
    }
  }

  stop(): void {
    const session = this.session;
    if (!session) {
      this.log(null, 'stop requested but no active voice session');
      return;
    }
    if (session.phase === 'stopping') {
      this.log(session.id, 'second stop while stopping; aborting now');
      this.abortSession(session, 'second stop tap');
      return;
    }
    if (session.phase === 'error') {
      this.log(session.id, 'stop requested after onerror; aborting');
      this.abortSession(session, 'stop after error');
      return;
    }
    this.log(session.id, `stop requested (phase=${session.phase}); calling stop()`);
    session.phase = 'stopping';
    this.callbacks.onPhase('stopping');
    this.clearTimer(session, 'startWatchdog');
    this.clearTimer(session, 'maxListen');
    try {
      session.recognition.stop();
    } catch (caught) {
      this.log(session.id, `stop() threw ${formatUnknownError(caught)}; aborting`);
      this.abortSession(session, 'stop() threw');
      return;
    }
    if (this.isCurrent(session)) {
      this.armStopEscalation(session);
    }
  }

  toggle(lang: string): void {
    const phase = this.session?.phase ?? 'idle';
    if (phase === 'starting' || phase === 'listening' || phase === 'stopping') this.stop();
    else this.start(lang);
  }

  dispose(): void {
    const session = this.session;
    if (!session) return;
    this.log(session.id, 'dispose (unmount); aborting active session');
    session.recognition.onresult = null;
    session.recognition.onerror = null;
    session.recognition.onend = null;
    session.recognition.onstart = null;
    this.abortSession(session, 'dispose');
  }
}
