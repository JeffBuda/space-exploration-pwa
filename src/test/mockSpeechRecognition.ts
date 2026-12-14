/**
 * Minimal fake `SpeechRecognition` for tests: records the configuration the
 * hook sets and lets a test drive interim/final results and errors by hand.
 * Install with `vi.stubGlobal('SpeechRecognition', MockSpeechRecognition)`.
 */
interface MockAlternative {
  readonly transcript: string;
}
interface MockResult {
  readonly isFinal: boolean;
  readonly length: number;
  item(index: number): MockAlternative;
  readonly 0: MockAlternative;
}
interface MockResultList {
  readonly length: number;
  item(index: number): MockResult;
  readonly 0: MockResult;
}
interface MockResultEvent {
  readonly resultIndex: number;
  readonly results: MockResultList;
}

function mockResult(transcript: string, isFinal: boolean): MockResult {
  const alternative = { transcript };
  return { isFinal, length: 1, item: () => alternative, 0: alternative };
}

function mockResultEvent(transcript: string, isFinal: boolean): MockResultEvent {
  const result = mockResult(transcript, isFinal);
  return { resultIndex: 0, results: { length: 1, item: () => result, 0: result } };
}

export class MockSpeechRecognition {
  static instances: MockSpeechRecognition[] = [];

  lang = '';
  interimResults = false;
  continuous = true;
  maxAlternatives = 0;
  onstart: (() => void) | null = null;
  onresult: ((event: MockResultEvent) => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  started = false;
  stopped = false;
  aborted = false;

  constructor() {
    MockSpeechRecognition.instances.push(this);
  }
  start(): void {
    this.started = true;
    this.onstart?.();
  }
  stop(): void {
    this.stopped = true;
    this.onend?.();
  }
  abort(): void {
    this.aborted = true;
  }
  emitInterim(transcript: string): void {
    this.onresult?.(mockResultEvent(transcript, false));
  }
  emitFinal(transcript: string): void {
    this.onresult?.(mockResultEvent(transcript, true));
  }
  emitError(code: string): void {
    this.onerror?.({ error: code });
    this.onend?.();
  }
  /** Error with no following `onend` — the stuck-session shape some mobile browsers produce. */
  emitErrorOnly(code: string): void {
    this.onerror?.({ error: code });
  }
}

export function resetMockSpeechRecognition(): void {
  MockSpeechRecognition.instances = [];
}

export function latestMockSpeechRecognition(): MockSpeechRecognition {
  const instance = MockSpeechRecognition.instances.at(-1);
  if (!instance) throw new Error('expected a recognition instance');
  return instance;
}
