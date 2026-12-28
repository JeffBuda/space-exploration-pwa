/** One reply, ready to speak: sentence-sized chunks and how to voice them. */
export interface SpeechRequest {
  readonly chunks: readonly string[];
  /** `voiceURI` of the voice to use; null leaves the choice to the browser. */
  readonly voiceUri: string | null;
  readonly rate: number;
  readonly pitch: number;
}

export interface SpeechPlayer {
  /** Speaks the request, cutting off anything still being spoken. */
  speak: (request: SpeechRequest) => void;
  /** Stops speaking and drops everything queued. */
  cancel: () => void;
  /**
   * Plays one silent utterance. iPhone Safari only starts speech from a tap, and one silent
   * utterance started inside a tap lets later replies speak without another.
   */
  prime: () => void;
  isSpeaking: () => boolean;
  subscribe: (listener: () => void) => () => void;
}

export interface SpeechPlayerDeps {
  readonly synth: Pick<SpeechSynthesis, 'speak' | 'cancel' | 'getVoices'>;
  readonly createUtterance: (text: string) => SpeechSynthesisUtterance;
}

const FALLBACK_LANG = 'en-US';
/** Typical speaking pace of a voice at rate 1, used to guess how long a chunk should take. */
const CHARS_PER_SECOND = 10;
const MIN_WATCHDOG_MS = 8_000;
const WATCHDOG_SLACK_MS = 5_000;

/**
 * Mobile browsers sometimes drop an utterance's `end` event, which would freeze the rest of the
 * reply; this is how long to wait for it before moving on.
 */
function watchdogMs(chunk: string, rate: number): number {
  const spokenMs = (chunk.length / (CHARS_PER_SECOND * rate)) * 1000;
  return Math.max(MIN_WATCHDOG_MS, spokenMs + WATCHDOG_SLACK_MS);
}

/**
 * Speaks a reply one sentence at a time. A new request, or `cancel`, ends the previous one for
 * good: events from an utterance of an older request are ignored.
 */
export function createSpeechPlayer({ synth, createUtterance }: SpeechPlayerDeps): SpeechPlayer {
  let run = 0;
  let speaking = false;
  let watchdog: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();

  const setSpeaking = (next: boolean): void => {
    if (speaking === next) return;
    speaking = next;
    listeners.forEach((listener) => {
      listener();
    });
  };

  const clearWatchdog = (): void => {
    if (watchdog !== undefined) clearTimeout(watchdog);
    watchdog = undefined;
  };

  const cancel = (): void => {
    run += 1;
    clearWatchdog();
    synth.cancel();
    setSpeaking(false);
  };

  const finish = (id: number): void => {
    if (id !== run) return;
    clearWatchdog();
    setSpeaking(false);
  };

  const buildUtterance = (request: SpeechRequest, chunk: string): SpeechSynthesisUtterance => {
    const utterance = createUtterance(chunk);
    const voice = synth.getVoices().find((candidate) => candidate.voiceURI === request.voiceUri);
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang ?? FALLBACK_LANG;
    utterance.rate = request.rate;
    utterance.pitch = request.pitch;
    return utterance;
  };

  const speakFrom = (request: SpeechRequest, index: number, id: number): void => {
    if (id !== run) return;
    if (index >= request.chunks.length) {
      finish(id);
      return;
    }
    const chunk = request.chunks[index];
    let settled = false;
    const advance = (): void => {
      if (settled || id !== run) return;
      settled = true;
      clearWatchdog();
      speakFrom(request, index + 1, id);
    };
    const utterance = buildUtterance(request, chunk);
    utterance.onend = advance;
    utterance.onerror = () => {
      settled = true;
      finish(id);
    };
    clearWatchdog();
    watchdog = setTimeout(advance, watchdogMs(chunk, request.rate));
    synth.speak(utterance);
  };

  return {
    speak: (request) => {
      cancel();
      if (request.chunks.length === 0) return;
      setSpeaking(true);
      speakFrom(request, 0, run);
    },
    cancel,
    prime: () => {
      cancel();
      const silent = createUtterance(' ');
      silent.volume = 0;
      synth.speak(silent);
    },
    isSpeaking: () => speaking,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
