import {
  SPEECH_END_GRACE_MS,
  SPEECH_ERROR_MESSAGES,
  SPEECH_FALLBACK_ERROR,
  SPEECH_MAX_LISTEN_MS,
  SPEECH_STALL_TIMEOUT_MS,
  SPEECH_START_TIMEOUT_MS,
  SPEECH_STOP_ESCALATION_MS,
  type ActiveSpeechSession,
} from './speechSessionState';

/** The controller surface the watchdog arming needs; the controller supplies the real thing. */
export interface SpeechWatchdogHost {
  log(sessionId: number | null, text: string): void;
  isCurrent(session: ActiveSpeechSession): boolean;
  stamp(session: ActiveSpeechSession): string;
  onError(code: string | null, message: string | null): void;
  abortSession(session: ActiveSpeechSession, reason: string): void;
  clearTimer(session: ActiveSpeechSession, key: 'endGrace'): void;
}

function errorMessage(code: string): string {
  return SPEECH_ERROR_MESSAGES[code] ?? SPEECH_FALLBACK_ERROR;
}

/** Bound the wait for `onstart`: a browser that never fires it must not wedge in `starting`. */
export function armStartWatchdog(host: SpeechWatchdogHost, session: ActiveSpeechSession): void {
  host.log(
    session.id,
    `watchdog startWatchdog armed timeout=${SPEECH_START_TIMEOUT_MS}ms ${host.stamp(session)}`
  );
  session.timers.startWatchdog = setTimeout(() => {
    if (!host.isCurrent(session) || session.phase !== 'starting') return;
    host.log(
      session.id,
      `start watchdog fired: onstart not fired within ${SPEECH_START_TIMEOUT_MS}ms ${host.stamp(session)}`
    );
    host.onError('start-timeout', errorMessage('start-timeout'));
    host.abortSession(session, 'start watchdog');
  }, SPEECH_START_TIMEOUT_MS);
}

/**
 * The second-time-around stall: `onstart` (and usually `onaudiostart`) fired but no
 * `onspeechstart`/`onresult` ever follows, so the session would sit "listening" until
 * the player taps stop into `aborted`/`no-speech`. Abort it as a clean no-speech:
 * the tap that follows starts a fresh instance, which is the re-init iOS needs.
 */
export function armStallWatchdog(host: SpeechWatchdogHost, session: ActiveSpeechSession): void {
  host.log(
    session.id,
    `watchdog stallWatchdog armed timeout=${SPEECH_STALL_TIMEOUT_MS}ms ${host.stamp(session)}`
  );
  session.timers.stallWatchdog = setTimeout(() => {
    if (!host.isCurrent(session) || session.phase !== 'listening' || session.sawSpeechActivity)
      return;
    host.log(
      session.id,
      `stall watchdog fired: onstart fired but no speechstart/result within ${SPEECH_STALL_TIMEOUT_MS}ms; aborting for clean re-init (next tap = fresh instance) ${host.stamp(session)}`
    );
    host.onError('no-speech', errorMessage('no-speech'));
    host.abortSession(session, 'stall watchdog');
  }, SPEECH_STALL_TIMEOUT_MS);
}

/** Bound one utterance: still listening after the max is a hung audio session, not a slow talker. */
export function armMaxListen(host: SpeechWatchdogHost, session: ActiveSpeechSession): void {
  host.log(
    session.id,
    `watchdog maxListen armed timeout=${SPEECH_MAX_LISTEN_MS}ms ${host.stamp(session)}`
  );
  session.timers.maxListen = setTimeout(() => {
    if (!host.isCurrent(session) || session.phase !== 'listening') return;
    host.log(
      session.id,
      `max-listen watchdog fired: still listening after ${SPEECH_MAX_LISTEN_MS}ms ${host.stamp(session)}`
    );
    host.onError('listen-timeout', errorMessage('listen-timeout'));
    host.abortSession(session, 'max-listen watchdog');
  }, SPEECH_MAX_LISTEN_MS);
}

/** Bound the wait for `onend` after `stop()`: escalate to `abort()` when it never lands. */
export function armStopEscalation(host: SpeechWatchdogHost, session: ActiveSpeechSession): void {
  host.log(
    session.id,
    `watchdog stopEscalation armed timeout=${SPEECH_STOP_ESCALATION_MS}ms ${host.stamp(session)}`
  );
  session.timers.stopEscalation = setTimeout(() => {
    if (!host.isCurrent(session) || session.phase !== 'stopping') return;
    host.log(
      session.id,
      `stop escalation fired: onend not fired within ${SPEECH_STOP_ESCALATION_MS}ms ${host.stamp(session)}`
    );
    host.abortSession(session, 'stop escalation');
  }, SPEECH_STOP_ESCALATION_MS);
}

/** After `onerror`/a final result the spec promises `onend`; bound the wait for it. */
export function armEndGrace(
  host: SpeechWatchdogHost,
  session: ActiveSpeechSession,
  afterWhat: string
): void {
  host.clearTimer(session, 'endGrace');
  host.log(
    session.id,
    `watchdog endGrace armed after=${afterWhat} timeout=${SPEECH_END_GRACE_MS}ms ${host.stamp(session)}`
  );
  session.timers.endGrace = setTimeout(() => {
    if (!host.isCurrent(session)) return;
    host.log(
      session.id,
      `end grace fired: onend never followed ${afterWhat} within ${String(SPEECH_END_GRACE_MS)}ms; aborting ${host.stamp(session)}`
    );
    host.abortSession(session, 'end grace');
  }, SPEECH_END_GRACE_MS);
}
