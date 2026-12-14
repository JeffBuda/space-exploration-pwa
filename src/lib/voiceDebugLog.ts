import { appendDebugLog } from './debugLog';

/**
 * The `voice-api` subtype of the Debug log (Comms > Log > Debug, Voice API filter):
 * every operation the StarBot voice composer performs against the Web Speech API —
 * start/stop/abort, browser callbacks, interim/final transcripts, errors and the
 * watchdog recoveries that unstuck a session — so a device session on iPhone can be
 * pasted into a debug report. Entries share the Debug log store (bounds, clear, copy).
 */
export const VOICE_DEBUG_LABEL = 'voice-api';

const MAX_TRANSCRIPT_CHARS = 120;

/** A transcript compact enough for one log line: single-line, length-capped. */
export function quoteVoiceTranscript(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  const shown =
    flat.length > MAX_TRANSCRIPT_CHARS ? `${flat.slice(0, MAX_TRANSCRIPT_CHARS)}…` : flat;
  return `"${shown}"`;
}

let nextVoiceSeq = 1;

/**
 * Append one Voice API line under the `voice-api` label, prefixed with a monotonic
 * `seq=N` so interleaved hook/UI/controller lines can be re-ordered after the fact
 * (timestamps alone tie within a millisecond on device).
 */
export function appendVoiceDebugLog(text: string): void {
  appendDebugLog(VOICE_DEBUG_LABEL, `seq=${String(nextVoiceSeq)} ${text}`, undefined, 'voice');
  nextVoiceSeq += 1;
}
