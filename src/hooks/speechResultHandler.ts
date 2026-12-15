import { formatUnknownError } from '@/lib/debugLog';
import { quoteVoiceTranscript } from '@/lib/voiceDebugLog';
import type { RecognitionResultEventLike } from './speechRecognitionApi';
import type { ActiveSpeechSession } from './speechSessionState';
import { requestSpeechStop, type SpeechSessionHost } from './speechSessionTeardown';
import { armEndGrace } from './speechWatchdogs';

/**
 * One `onresult` event: stream the interim preview, hand an accepted final to the
 * chat exactly once, then stop the instance cleanly (sitting in `listening` on
 * endGrace alone leaves the WebKit audio session held — the tap-#2 stall).
 */
export function handleSpeechResult(
  host: SpeechSessionHost,
  session: ActiveSpeechSession,
  event: RecognitionResultEventLike
): void {
  if (!host.isCurrent(session)) {
    host.log(session.id, 'stale onresult ignored (session already superseded)');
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
    host.log(session.id, `onresult extraction threw ${formatUnknownError(caught)}`);
    return;
  }
  session.resultCount += event.results.length;
  session.sawSpeechActivity = true;
  host.clearTimer(session, 'stallWatchdog');
  // Active-result detail (the result at resultIndex): finality, confidence, size — read defensively.
  let activeDetail = 'active=-';
  try {
    const active = event.results.item(event.resultIndex);
    const alt = active.item(0);
    activeDetail = `activeFinal=${String(active.isFinal)}${alt.confidence === undefined ? '' : ` confidence=${String(alt.confidence)}`} transcriptLen=${String(alt.transcript.length)}`;
  } catch {
    // Detail is diagnostic only; the transcript extraction above already reported a real fault.
  }
  host.log(
    session.id,
    `onresult resultIndex=${String(event.resultIndex)} results=${String(event.results.length)} ${activeDetail} preview=${quoteVoiceTranscript(`${interim}${finalText}`)} ${host.stamp(session)}`
  );
  if (interim !== session.lastInterim) {
    session.lastInterim = interim;
    host.log(
      session.id,
      `interim resultIndex=${String(event.resultIndex)} results=${String(event.results.length)} ${quoteVoiceTranscript(interim)}`
    );
  }
  host.onInterim(interim);
  const text = finalText.trim();
  if (text === '') return;
  if (session.submitted) {
    host.log(session.id, `duplicate final suppressed ${quoteVoiceTranscript(text)}`);
    return;
  }
  session.submitted = true;
  host.log(session.id, `final transcript ${quoteVoiceTranscript(text)}; submitting to chat`);
  try {
    host.onFinal(text);
  } catch (caught) {
    host.log(session.id, `onFinal callback threw ${formatUnknownError(caught)}`);
  }
  if (!host.isCurrent(session)) {
    host.log(
      session.id,
      `final submitted but session superseded during onFinal; no stop() ${host.stamp(session)}`
    );
    return;
  }
  if (session.phase === 'stopping') {
    host.log(
      session.id,
      `final received while already stopping; stop() already requested ${host.stamp(session)}`
    );
    armEndGrace(host, session, 'a final result');
    return;
  }
  requestSpeechStop(host, session, 'final-result');
}
