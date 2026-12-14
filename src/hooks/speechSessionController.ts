import { formatUnknownError } from '@/lib/debugLog';
import { appendVoiceDebugLog, quoteVoiceTranscript } from '@/lib/voiceDebugLog';
import {
  END_GRACE_MS,
  ERROR_MESSAGES,
  FALLBACK_ERROR,
  MAX_LISTEN_MS,
  SPEECH_START_TIMEOUT_MS,
  START_TIMEOUT_MS,
  STOP_ESCALATION_MS,
  RECOGNITION_HANDLER_KEYS,
  SESSION_TIMER_KEYS,
  emptySessionTimers,
  extractResultTexts,
  getRecognitionConstructor,
  type ActiveSession,
  type ExtractedResultTexts,
  type RecognitionErrorEventLike,
  type RecognitionLike,
  type RecognitionResultEventLike,
  type RecognitionStage,
  type SessionCallbacks,
} from './speechRecognitionApi';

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

  /** Log a line tagged with its session id. */
  private note(session: ActiveSession, text: string): void {
    this.log(session.id, text);
  }

  /** Report an error code with its player-friendly message (or the fallback copy). */
  private fail(code: string): void {
    this.callbacks.onError(code, ERROR_MESSAGES[code] ?? FALLBACK_ERROR);
  }

  private clearTimer(session: ActiveSession, key: keyof ActiveSession['timers']): void {
    const timer = session.timers[key];
    if (timer !== null) clearTimeout(timer);
    session.timers[key] = null;
  }

  private clearAllTimers(session: ActiveSession): void {
    SESSION_TIMER_KEYS.forEach((key) => {
      this.clearTimer(session, key);
    });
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
    this.note(session, `${reason}: calling abort()`);
    this.finish(session);
    try {
      session.recognition.abort();
    } catch (caught) {
      this.note(session, `abort() threw ${formatUnknownError(caught)}`);
    }
  }

  /** Arm one watchdog timer; `onFire` runs only while its session is still current. */
  private armWatchdog(
    session: ActiveSession,
    key: keyof ActiveSession['timers'],
    ms: number,
    onFire: () => void
  ): void {
    this.clearTimer(session, key);
    session.timers[key] = setTimeout(() => {
      if (this.isCurrent(session)) onFire();
    }, ms);
  }

  private armStartWatchdog(session: ActiveSession): void {
    this.armWatchdog(session, 'startWatchdog', START_TIMEOUT_MS, () => {
      if (session.phase !== 'starting') return;
      this.log(
        session.id,
        `start watchdog: onstart not fired within ${String(START_TIMEOUT_MS)}ms; aborting`
      );
      this.fail('start-timeout');
      this.abortSession(session, 'start watchdog');
    });
  }

  /**
   * iOS WebKit can open the mic (`onstart`/`onaudiostart`) yet never engage speech
   * recognition on a repeat session: no `onspeechstart`, no results, no error. Bound
   * that silence; speaking (or any result) disarms it.
   */
  private armSpeechStartWatchdog(session: ActiveSession): void {
    this.armWatchdog(session, 'speechStartWatchdog', SPEECH_START_TIMEOUT_MS, () => {
      if (session.phase !== 'listening' || session.speechStarted || session.resultCount > 0) return;
      this.log(
        session.id,
        `speech-start watchdog: audio open but no speech/result in ${String(SPEECH_START_TIMEOUT_MS)}ms audio=${String(session.audioStarted)}; aborting`
      );
      this.fail('no-speech');
      this.abortSession(session, 'speech-start watchdog');
    });
  }

  private armMaxListen(session: ActiveSession): void {
    this.armWatchdog(session, 'maxListen', MAX_LISTEN_MS, () => {
      if (session.phase !== 'listening') return;
      this.log(
        session.id,
        `max-listen watchdog: still listening after ${String(MAX_LISTEN_MS)}ms; aborting`
      );
      this.fail('listen-timeout');
      this.abortSession(session, 'max-listen watchdog');
    });
  }

  private armStopEscalation(session: ActiveSession): void {
    this.armWatchdog(session, 'stopEscalation', STOP_ESCALATION_MS, () => {
      if (session.phase !== 'stopping') return;
      this.log(
        session.id,
        `stop escalation: onend not fired within ${String(STOP_ESCALATION_MS)}ms after stop(); aborting`
      );
      this.abortSession(session, 'stop escalation');
    });
  }

  /** After `onerror`/a final result the spec promises `onend`; bound the wait for it. */
  private armEndGrace(session: ActiveSession, afterWhat: string): void {
    this.armWatchdog(session, 'endGrace', END_GRACE_MS, () => {
      this.log(
        session.id,
        `end grace: onend never followed ${afterWhat} within ${String(END_GRACE_MS)}ms; aborting`
      );
      this.abortSession(session, 'end grace');
    });
  }

  private handleStart(session: ActiveSession): void {
    if (!this.isCurrent(session)) {
      this.note(session, 'stale onstart ignored (session already superseded)');
      return;
    }
    this.clearTimer(session, 'startWatchdog');
    session.phase = 'listening';
    this.callbacks.onPhase('listening');
    this.note(session, `onstart after ${String(Date.now() - session.startedAtMs)}ms`);
    this.armSpeechStartWatchdog(session);
  }

  /** Audio/speech stage boundaries: logged so a stall shows exactly which stage never fired. */
  private handleStageEvent(session: ActiveSession, stage: RecognitionStage): void {
    if (!this.isCurrent(session)) {
      this.note(session, `stale on${stage} ignored (session already superseded)`);
      return;
    }
    if (stage === 'audiostart') session.audioStarted = true;
    if (stage === 'speechstart') {
      session.speechStarted = true;
      this.clearTimer(session, 'speechStartWatchdog');
    }
    this.note(session, `on${stage} after ${String(Date.now() - session.startedAtMs)}ms`);
  }

  private handleResult(session: ActiveSession, event: RecognitionResultEventLike): void {
    if (!this.isCurrent(session)) {
      this.note(session, 'stale onresult ignored (session already superseded)');
      return;
    }
    let extracted: ExtractedResultTexts;
    try {
      extracted = extractResultTexts(event);
    } catch (caught) {
      this.note(session, `onresult extraction threw ${formatUnknownError(caught)}`);
      return;
    }
    const { interim, finalText, confidence } = extracted;
    session.resultCount += event.results.length;
    this.clearTimer(session, 'speechStartWatchdog');
    const confidenceText = confidence === undefined ? '-' : String(confidence);
    if (interim !== session.lastInterim) {
      session.lastInterim = interim;
      this.note(
        session,
        `interim resultIndex=${String(event.resultIndex)} results=${String(event.results.length)} confidence=${confidenceText} ${quoteVoiceTranscript(interim)}`
      );
    }
    this.callbacks.onInterim(interim);
    const text = finalText.trim();
    if (text === '') return;
    if (session.submitted) {
      this.note(session, `duplicate final suppressed ${quoteVoiceTranscript(text)}`);
      return;
    }
    session.submitted = true;
    this.note(
      session,
      `final transcript ${quoteVoiceTranscript(text)} confidence=${confidenceText}; submitting to chat`
    );
    try {
      this.callbacks.onFinal(text);
    } catch (caught) {
      this.note(session, `onFinal callback threw ${formatUnknownError(caught)}`);
    }
    this.armEndGrace(session, 'a final result');
  }

  private handleError(session: ActiveSession, event: RecognitionErrorEventLike): void {
    if (!this.isCurrent(session)) {
      this.note(session, `stale onerror (${event.error}) ignored (session already superseded)`);
      return;
    }
    this.note(session, `onerror code=${event.error}`);
    this.clearAllTimers(session);
    session.phase = 'error';
    this.callbacks.onPhase('idle');
    if (event.error !== 'aborted') {
      this.fail(event.error);
    }
    this.armEndGrace(session, 'onerror');
  }

  private handleEnd(session: ActiveSession): void {
    if (!this.isCurrent(session)) {
      this.note(session, 'stale onend ignored (session already superseded)');
      return;
    }
    this.note(
      session,
      `onend duration=${String(Date.now() - session.startedAtMs)}ms res=${String(session.resultCount)} sub=${String(session.submitted)} audio=${String(session.audioStarted)} speech=${String(session.speechStarted)}`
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
      audioStarted: false,
      speechStarted: false,
      timers: emptySessionTimers(),
    };
    try {
      recognition.lang = lang;
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;
      recognition.onstart = () => this.handleStart(session);
      recognition.onaudiostart = () => this.handleStageEvent(session, 'audiostart');
      recognition.onaudioend = () => this.handleStageEvent(session, 'audioend');
      recognition.onspeechstart = () => this.handleStageEvent(session, 'speechstart');
      recognition.onspeechend = () => this.handleStageEvent(session, 'speechend');
      recognition.onresult = (event) => this.handleResult(session, event);
      recognition.onerror = (event) => this.handleError(session, event);
      recognition.onend = () => this.handleEnd(session);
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
      this.note(session, 'second stop while stopping; aborting now');
      this.abortSession(session, 'second stop tap');
      return;
    }
    if (session.phase === 'error') {
      this.note(session, 'stop requested after onerror; aborting');
      this.abortSession(session, 'stop after error');
      return;
    }
    this.note(session, `stop requested (phase=${session.phase}); calling stop()`);
    session.phase = 'stopping';
    this.callbacks.onPhase('stopping');
    this.clearAllTimers(session);
    try {
      session.recognition.stop();
    } catch (caught) {
      this.note(session, `stop() threw ${formatUnknownError(caught)}; aborting`);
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
    this.note(session, 'dispose (unmount); aborting active session');
    Object.assign(
      session.recognition,
      Object.fromEntries(RECOGNITION_HANDLER_KEYS.map((key) => [key, null]))
    );
    this.abortSession(session, 'dispose');
  }
}
