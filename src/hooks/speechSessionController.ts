import { formatUnknownError } from '@/lib/debugLog';
import { appendVoiceDebugLog } from '@/lib/voiceDebugLog';
import {
  getRecognitionConstructor,
  type RecognitionErrorEventLike,
  type RecognitionLike,
  type RecognitionResultEventLike,
} from './speechRecognitionApi';

import {
  createActiveSpeechSession,
  detachSpeechHandlers,
  formatSpeechStamp,
  SPEECH_ERROR_MESSAGES,
  SPEECH_FALLBACK_ERROR,
  SPEECH_LIFECYCLE_NAMES,
  SPEECH_TIMER_KEYS,
  type ActiveSpeechSession,
  type SpeechSessionCallbacks,
} from './speechSessionState';
import { handleSpeechResult } from './speechResultHandler';
import {
  cleanupSpeechSessionWithoutAbort,
  requestSpeechStop,
  type SpeechSessionHost,
} from './speechSessionTeardown';
import { armEndGrace, armMaxListen, armStallWatchdog, armStartWatchdog } from './speechWatchdogs';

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

  constructor(
    private readonly callbacks: SessionCallbacks,
    private readonly hookTag = 'hook?'
  ) {}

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

  private stamp(session: ActiveSession): string {
    return formatSpeechStamp(session, this.hookTag);
  }

  /** Whether a session is active (the hook logs this on unmount cleanup). */
  hasActiveSession(): boolean {
    return this.session !== null;
  }

  private clearTimer(session: ActiveSession, key: keyof ActiveSession['timers']): void {
    const timer = session.timers[key];
    if (timer !== null) {
      clearTimeout(timer);
      this.log(session.id, `watchdog ${key} cleared early ${this.stamp(session)}`);
    }
    session.timers[key] = null;
  }

  private clearAllTimers(session: ActiveSession): void {
    for (const key of SPEECH_TIMER_KEYS) this.clearTimer(session, key);
  }

  /** End the session: drop the instance, cancel watchdogs, and reset the UI to idle. */
  private finish(session: ActiveSession): void {
    if (!this.isCurrent(session)) return;
    const stampText = this.stamp(session);
    this.clearAllTimers(session);
    detachSpeechHandlers(session.recognition);
    this.session = null;
    session.phase = 'idle';
    this.log(
      session.id,
      `finish: session cleared to null, onPhase('idle') emitted sessionId=${String(session.id)} ${stampText}`
    );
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

  /** The watchdog/teardown/result surface, bound to this controller. */
  private watchdogHost(): SpeechSessionHost {
    return {
      log: (sessionId, logText) => this.log(sessionId, logText),
      isCurrent: (candidate) => this.isCurrent(candidate),
      stamp: (candidate) => this.stamp(candidate),
      onError: (code, message) => this.callbacks.onError(code, message),
      onPhase: (phase) => this.callbacks.onPhase(phase),
      onInterim: (text) => this.callbacks.onInterim(text),
      onFinal: (text) => this.callbacks.onFinal(text),
      abortSession: (candidate, reason) => this.abortSession(candidate, reason),
      clearTimer: (candidate, key) => this.clearTimer(candidate, key),
      clearAllTimers: (candidate) => this.clearAllTimers(candidate),
      clearCurrent: (candidate) => {
        if (this.isCurrent(candidate)) this.session = null;
      },
    };
  }

  private handleStart(session: ActiveSession): void {
    if (!this.isCurrent(session)) {
      this.log(session.id, 'stale onstart ignored (session already superseded)');
      return;
    }
    this.clearTimer(session, 'startWatchdog');
    session.onstartAtMs = Date.now();
    session.phase = 'listening';
    armStallWatchdog(this.watchdogHost(), session);
    this.callbacks.onPhase('listening');
    this.log(
      session.id,
      `onstart after ${String(Date.now() - session.startedAtMs)}ms ${this.stamp(session)}`
    );
  }

  /** Audio/speech pipeline callbacks: their presence/absence vs `onstart` is the second-time-around clue. */
  private handleLifecycle(session: ActiveSession, name: string): void {
    if (!this.isCurrent(session)) {
      this.log(session.id, `stale ${name} ignored (superseded) ${this.stamp(session)}`);
      return;
    }
    if (name === 'onspeechstart') {
      session.sawSpeechActivity = true;
      this.clearTimer(session, 'stallWatchdog');
    }
    this.log(session.id, `${name} ${this.stamp(session)}`);
  }

  private handleResult(session: ActiveSession, event: RecognitionResultEventLike): void {
    handleSpeechResult(this.watchdogHost(), session, event);
  }

  private handleError(session: ActiveSession, event: RecognitionErrorEventLike): void {
    if (!this.isCurrent(session)) {
      this.log(session.id, `stale onerror (${event.error}) ignored (session already superseded)`);
      return;
    }
    const phaseBefore = session.phase;
    this.log(
      session.id,
      `onerror code=${event.error}${event.message ? ` message="${event.message}"` : ''} phaseBefore=${phaseBefore} ${this.stamp(session)}`
    );
    this.clearTimer(session, 'startWatchdog');
    this.clearTimer(session, 'stallWatchdog');
    this.clearTimer(session, 'maxListen');
    session.errorCode = event.error;
    session.phase = 'error';
    this.callbacks.onPhase('idle');
    if (event.error !== 'aborted') {
      this.callbacks.onError(
        event.error,
        SPEECH_ERROR_MESSAGES[event.error] ?? SPEECH_FALLBACK_ERROR
      );
    }
    armEndGrace(this.watchdogHost(), session, 'onerror');
    this.log(
      session.id,
      `onerror handled phaseBefore=${phaseBefore} phaseAfter=${session.phase} endGrace=armed error=${event.error} ${this.stamp(session)}`
    );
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
    if (existing?.phase === 'error') {
      this.log(
        existing.id,
        `start requested while previous session is error; cleaning up without abort() first ${this.stamp(existing)}`
      );
      cleanupSpeechSessionWithoutAbort(this.watchdogHost(), existing, 'superseded by new start');
    } else if (existing) {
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
    armStartWatchdog(this.watchdogHost(), session);
    armMaxListen(this.watchdogHost(), session);
    this.log(
      id,
      `calling start() inst=inst${String(instanceId)} phase=${session.phase} lang=${lang} continuous=false interimResults=true ${this.stamp(session)}`
    );
    try {
      recognition.start();
    } catch (caught) {
      this.log(id, `start() threw ${formatUnknownError(caught)} ${this.stamp(session)}`);
      this.finish(session);
      this.callbacks.onError('start-failed', SPEECH_FALLBACK_ERROR);
      return;
    }
    this.log(
      id,
      `start() returned inst=inst${String(instanceId)} phase=${session.phase} ${this.stamp(session)}`
    );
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
      this.log(
        session.id,
        `stop requested after onerror; cleaning up without abort() ${this.stamp(session)}`
      );
      cleanupSpeechSessionWithoutAbort(this.watchdogHost(), session, 'stop after error');
      return;
    }
    requestSpeechStop(this.watchdogHost(), session, 'user-tap');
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
      this.log(
        null,
        'dispose (unmount) with no active session: no stop()/abort() needed stopCalled=false abortCalled=false'
      );
      return;
    }
    const active =
      session.phase === 'starting' || session.phase === 'listening' || session.phase === 'stopping';
    this.log(
      session.id,
      `dispose (unmount) sessionId=${String(session.id)} inst=inst${String(session.instanceId)} phase=${session.phase} stopCalled=false abortCalled=${String(active)} ${this.stamp(session)}`
    );
    if (active) {
      detachSpeechHandlers(session.recognition);
      this.abortSession(session, 'dispose');
      return;
    }
    cleanupSpeechSessionWithoutAbort(this.watchdogHost(), session, 'dispose');
  }
}
