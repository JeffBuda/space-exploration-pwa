import { formatUnknownError } from '@/lib/debugLog';
import { armStopEscalation, type SpeechWatchdogHost } from './speechWatchdogs';
import {
  detachSpeechHandlers,
  type ActiveSpeechSession,
  type SpeechRecognitionPhase,
} from './speechSessionState';

/** The controller surface session teardown needs; the controller supplies the real thing. */
export interface SpeechSessionHost extends SpeechWatchdogHost {
  clearTimer(session: ActiveSpeechSession, key: keyof ActiveSpeechSession['timers']): void;
  onPhase(phase: SpeechRecognitionPhase): void;
  onInterim(text: string): void;
  onFinal(text: string): void;
  clearAllTimers(session: ActiveSpeechSession): void;
  /** Drop `session` as the current session when it still is the current one. */
  clearCurrent(session: ActiveSpeechSession): void;
}

/**
 * Ask the instance to stop and bound the wait for `onend` with the stop escalation:
 * clears the start/stall/max-listen timers, moves to `stopping`, and logs around the
 * `stop()` call so a hung WebKit stop is visible (and escalates) instead of wedging.
 */
export function requestSpeechStop(
  host: SpeechSessionHost,
  session: ActiveSpeechSession,
  source: string
): void {
  host.log(
    session.id,
    `stop requested source=${source} (phase=${session.phase}); calling stop() ${host.stamp(session)}`
  );
  session.phase = 'stopping';
  host.onPhase('stopping');
  host.clearTimer(session, 'startWatchdog');
  host.clearTimer(session, 'stallWatchdog');
  host.clearTimer(session, 'maxListen');
  host.log(
    session.id,
    `calling stop() source=${source} inst=inst${String(session.instanceId)} ${host.stamp(session)}`
  );
  try {
    session.recognition.stop();
  } catch (caught) {
    host.log(
      session.id,
      `stop() threw source=${source} ${formatUnknownError(caught)}; aborting ${host.stamp(session)}`
    );
    host.abortSession(session, 'stop() threw');
    return;
  }
  if (host.isCurrent(session)) {
    host.log(
      session.id,
      `stop() returned source=${source}; stopEscalation armed ${host.stamp(session)}`
    );
    armStopEscalation(host, session);
  } else {
    host.log(
      session.id,
      `stop() returned source=${source}; session already ended (onend during stop), stopEscalation not armed ${host.stamp(session)}`
    );
  }
}

/**
 * Drop a session whose instance already errored (UI already idle, `onend` may never come):
 * cancel its timers and detach its handlers WITHOUT `abort()` — hammering an errored
 * WebKit instance right before a fresh `start()` is the tap-#2 wedge this avoids.
 */
export function cleanupSpeechSessionWithoutAbort(
  host: SpeechSessionHost,
  session: ActiveSpeechSession,
  reason: string
): void {
  host.log(
    session.id,
    `cleanup without abort (${reason}): timers cleared, handlers detached, stopCalled=false abortCalled=false sessionId=${String(session.id)} ${host.stamp(session)}`
  );
  host.clearAllTimers(session);
  detachSpeechHandlers(session.recognition);
  host.clearCurrent(session);
  session.phase = 'idle';
  host.log(
    session.id,
    `cleanup without abort (${reason}): session dropped to null ${host.stamp(session)}`
  );
}
