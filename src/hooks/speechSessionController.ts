import { formatUnknownError } from '@/lib/debugLog';
import { appendVoiceDebugLog, quoteVoiceTranscript } from '@/lib/voiceDebugLog';
import {
  getRecognitionConstructor,
  type RecognitionErrorEventLike,
  type RecognitionLike,
  type RecognitionResultEventLike,
} from './speechRecognitionApi';

import {
  createActiveSpeechSession,
  SPEECH_END_GRACE_MS,
  SPEECH_ERROR_MESSAGES,
  SPEECH_FALLBACK_ERROR,
  SPEECH_LIFECYCLE_NAMES,
  SPEECH_MAX_LISTEN_MS,
  SPEECH_START_TIMEOUT_MS,
  SPEECH_STOP_ESCALATION_MS,
  SPEECH_TIMER_KEYS,
  type ActiveSpeechSession,
  type SpeechSessionCallbacks,
} from './speechSessionState';

export type { SpeechRecognitionPhase } from './speechSessionState';

type SessionCallbacks = SpeechSessionCallbacks;
type ActiveSession = ActiveSpeechSession;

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
  private nextInstanceId = 1;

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

  /** `instN t+Xms phase=Y` suffix tying a line to its constructor instance and start clock. */
  private stamp(session: ActiveSession): string {
    const elapsed = Date.now() - session.startedAtMs;
    return `inst=inst${String(session.instanceId)} t+${String(elapsed)}ms phase=${session.phase}`;
  }

  /** Whether a session is active (the hook logs this on unmount cleanup). */
  hasActiveSession(): boolean {
    return this.session !== null;
  }

  private clearTimer(session: ActiveSession, key: keyof ActiveSession['timers']): void {
    const timer = session.timers[key];
    if (timer !== null) clearTimeout(timer);
    session.timers[key] = null;
  }

  private clearAllTimers(session: ActiveSession): void {
    for (const key of SPEECH_TIMER_KEYS) this.clearTimer(session, key);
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
    this.log(session.id, `${reason}: calling abort() ${this.stamp(session)}`);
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
      this.log(session.id, `start watchdog: onstart not fired within ${SPEECH_START_TIMEOUT_MS}ms`);
      this.callbacks.onError(
        'start-timeout',
        SPEECH_ERROR_MESSAGES['start-timeout'] ?? SPEECH_FALLBACK_ERROR
      );
      this.abortSession(session, 'start watchdog');
    }, SPEECH_START_TIMEOUT_MS);
  }

  private armMaxListen(session: ActiveSession): void {
    session.timers.maxListen = setTimeout(() => {
      if (!this.isCurrent(session) || session.phase !== 'listening') return;
      this.log(session.id, `max-listen watchdog: still listening after ${SPEECH_MAX_LISTEN_MS}ms`);
      this.callbacks.onError(
        'listen-timeout',
        SPEECH_ERROR_MESSAGES['listen-timeout'] ?? SPEECH_FALLBACK_ERROR
      );
      this.abortSession(session, 'max-listen watchdog');
    }, SPEECH_MAX_LISTEN_MS);
  }

  private armStopEscalation(session: ActiveSession): void {
    session.timers.stopEscalation = setTimeout(() => {
      if (!this.isCurrent(session) || session.phase !== 'stopping') return;
      this.log(
        session.id,
        `stop escalation: onend not fired within ${SPEECH_STOP_ESCALATION_MS}ms`
      );
      this.abortSession(session, 'stop escalation');
    }, SPEECH_STOP_ESCALATION_MS);
  }

  /** After `onerror`/a final result the spec promises `onend`; bound the wait for it. */
  private armEndGrace(session: ActiveSession, afterWhat: string): void {
    this.clearTimer(session, 'endGrace');
    session.timers.endGrace = setTimeout(() => {
      if (!this.isCurrent(session)) return;
      this.log(
        session.id,
        `end grace: onend never followed ${afterWhat} within ${String(SPEECH_END_GRACE_MS)}ms; aborting`
      );
      this.abortSession(session, 'end grace');
    }, SPEECH_END_GRACE_MS);
  }

  private handleStart(session: ActiveSession): void {
    if (!this.isCurrent(session)) {
      this.log(session.id, 'stale onstart ignored (session already superseded)');
      return;
    }
    this.clearTimer(session, 'startWatchdog');
    session.phase = 'listening';
    this.callbacks.onPhase('listening');
    this.log(
      session.id,
      `onstart after ${String(Date.now() - session.startedAtMs)}ms ${this.stamp(session)}`
    );
  }

  /** Audio/speech pipeline callbacks: their presence/absence vs `onstart` is the second-time-around clue. */
  private handleLifecycle(session: ActiveSession, name: string): void {
    if (!this.isCurrent(session))
      this.log(session.id, `stale ${name} ignored (superseded) ${this.stamp(session)}`);
    else this.log(session.id, `${name} ${this.stamp(session)}`);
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
    // Active-result detail (the result at resultIndex): finality, confidence, size — read defensively.
    let activeDetail = 'active=-';
    try {
      const active = event.results.item(event.resultIndex);
      const alt = active.item(0);
      activeDetail = `activeFinal=${String(active.isFinal)}${alt.confidence === undefined ? '' : ` confidence=${String(alt.confidence)}`} transcriptLen=${String(alt.transcript.length)}`;
    } catch {
      // Detail is diagnostic only; the transcript extraction above already reported a real fault.
    }
    this.log(
      session.id,
      `onresult resultIndex=${String(event.resultIndex)} results=${String(event.results.length)} ${activeDetail} preview=${quoteVoiceTranscript(`${interim}${finalText}`)} ${this.stamp(session)}`
    );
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
    this.log(
      session.id,
      `onerror code=${event.error}${event.message ? ` message="${event.message}"` : ''} ${this.stamp(session)}`
    );
    this.clearTimer(session, 'startWatchdog');
    this.clearTimer(session, 'maxListen');
    session.phase = 'error';
    this.callbacks.onPhase('idle');
    if (event.error !== 'aborted') {
      this.callbacks.onError(
        event.error,
        SPEECH_ERROR_MESSAGES[event.error] ?? SPEECH_FALLBACK_ERROR
      );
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
      `onend duration=${String(Date.now() - session.startedAtMs)}ms durationMs=${String(Date.now() - session.startedAtMs)} results=${String(session.resultCount)} resultsCount=${String(session.resultCount)} submitted=${String(session.submitted)} finalPhase=idle ${this.stamp(session)}`
    );
    this.finish(session);
  }

  start(lang: string): void {
    const existing = this.session;
    if (existing && (existing.phase === 'starting' || existing.phase === 'listening')) {
      this.log(
        existing.id,
        `start requested while ${existing.phase}; ignored guard=already-${existing.phase} ${this.stamp(existing)}`
      );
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
      this.log(
        null,
        'start requested but Web Speech is unavailable (no constructor) guard=unsupported'
      );
      return;
    }
    const id = this.nextId;
    this.nextId += 1;
    const instanceId = this.nextInstanceId;
    this.nextInstanceId += 1;
    this.log(
      id,
      `start requested ctor=${found.kind} lang=${lang} continuous=false interimResults=true maxAlternatives=1 inst=inst${String(instanceId)} new-instance reused=false`
    );
    this.callbacks.onError(null, null);
    this.callbacks.onInterim('');
    let recognition: RecognitionLike;
    try {
      recognition = new found.ctor();
      this.log(id, `constructor inst=inst${String(instanceId)} created=true reused=false`);
    } catch (caught) {
      this.log(
        id,
        `constructor threw ${formatUnknownError(caught)} inst=inst${String(instanceId)}`
      );
      this.callbacks.onError('start-failed', SPEECH_FALLBACK_ERROR);
      return;
    }
    const session = createActiveSpeechSession(id, instanceId, recognition);
    try {
      recognition.lang = lang;
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;
      recognition.onstart = () => this.handleStart(session);
      recognition.onresult = (event) => this.handleResult(session, event);
      recognition.onerror = (event) => this.handleError(session, event);
      recognition.onend = () => this.handleEnd(session);
      for (const name of SPEECH_LIFECYCLE_NAMES)
        recognition[name] = () => this.handleLifecycle(session, name);
    } catch (caught) {
      this.log(id, `configuration/handler assignment threw ${formatUnknownError(caught)}`);
      this.callbacks.onError('start-failed', SPEECH_FALLBACK_ERROR);
      return;
    }
    this.session = session;
    this.callbacks.onPhase('starting');
    this.armStartWatchdog(session);
    this.armMaxListen(session);
    this.log(id, `calling start() inst=inst${String(instanceId)}`);
    try {
      recognition.start();
    } catch (caught) {
      this.log(id, `start() threw ${formatUnknownError(caught)}`);
      this.finish(session);
      this.callbacks.onError('start-failed', SPEECH_FALLBACK_ERROR);
    }
  }

  stop(): void {
    const session = this.session;
    if (!session) {
      this.log(null, 'stop requested but no active voice session guard=no-session');
      return;
    }
    if (session.phase === 'stopping') {
      this.log(session.id, `second stop while stopping; aborting now ${this.stamp(session)}`);
      this.abortSession(session, 'second stop tap');
      return;
    }
    if (session.phase === 'error') {
      this.log(session.id, `stop requested after onerror; aborting ${this.stamp(session)}`);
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
    const session = this.session;
    this.log(
      session?.id ?? null,
      `toggle phase=${phase} -> ${phase === 'starting' || phase === 'listening' || phase === 'stopping' ? 'stopListening' : 'startListening'}${session ? ` ${this.stamp(session)}` : ''}`
    );
    if (phase === 'starting' || phase === 'listening' || phase === 'stopping') this.stop();
    else this.start(lang);
  }

  dispose(): void {
    const session = this.session;
    if (!session) {
      this.log(null, 'dispose (unmount) with no active session: no stop()/abort() needed');
      return;
    }
    this.log(
      session.id,
      `dispose (unmount); aborting active session (stop/abort cleanup) ${this.stamp(session)}`
    );
    for (const key of ['onresult', 'onerror', 'onend', 'onstart'] as const)
      session.recognition[key] = null;
    for (const name of SPEECH_LIFECYCLE_NAMES) session.recognition[name] = null;
    this.abortSession(session, 'dispose');
  }
}
