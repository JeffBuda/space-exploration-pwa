import { noop } from '@/lib/noop';
import { judgeClip } from '@/lib/voiceAudio';
import { appendVoiceDebugLog } from '@/lib/voiceDebugLog';
import { cleanTranscript } from '@/lib/voiceTranscript';
import { captureErrorCode, onDeviceErrorMessage } from './onDeviceVoiceMessages';
import type { AudioCapture, MicTake, OnDeviceSnapshot, SpeechModel } from './onDeviceVoiceTypes';

export interface OnDeviceVoiceDeps {
  readonly capture: AudioCapture;
  readonly model: SpeechModel;
  /** The browser can record audio and run WebAssembly; asked on every render. */
  readonly supported: () => boolean;
  /** A take ends by itself after this long. */
  readonly maxTakeMs: number;
  readonly log?: (text: string) => void;
}

type FinalHandler = (text: string) => void;

interface Subscription {
  readonly notify: () => void;
  readonly onFinal: FinalHandler | undefined;
}

type CacheState = 'unknown' | 'cached' | 'absent';

const IDLE: OnDeviceSnapshot = { stage: 'idle', progress: null, error: null, notice: null };
const READY_NOTICE = 'Voice is ready. Tap the microphone and speak.';

/**
 * One voice take at a time on the device itself: record from the microphone, recognize with a
 * downloaded Whisper model, hand the text to the subscriber. The microphone opens for each take
 * and closes after it, the way the phone test showed iOS tolerates. A take that is cancelled
 * or superseded bumps `generation`, so its late results are dropped. The model and the consent to
 * download it outlive any one screen, so a controller is shared across mounts.
 */
export class OnDeviceVoiceController {
  private snapshot: OnDeviceSnapshot = IDLE;
  private readonly subscriptions = new Set<Subscription>();
  private cacheState: CacheState = 'unknown';
  private cacheProbe: Promise<void> | null = null;
  private consented = false;
  private modelReady = false;
  private modelLoad: Promise<void> | null = null;
  private take: MicTake | null = null;
  private takeTimer: ReturnType<typeof setTimeout> | null = null;
  private generation = 0;

  constructor(private readonly deps: OnDeviceVoiceDeps) {}

  get supported(): boolean {
    return this.deps.supported();
  }

  readonly getSnapshot = (): OnDeviceSnapshot => this.snapshot;

  /**
   * Registers a listener and the handler for finished text. The newest subscription's handler
   * receives the text, so a re-render with a fresh callback never loses a take. When the last
   * subscription leaves, an open take is cancelled, after a microtask so a re-subscribe in the
   * same commit does not count as leaving.
   */
  readonly subscribe = (notify: () => void, onFinal?: FinalHandler): (() => void) => {
    const subscription: Subscription = { notify, onFinal };
    this.subscriptions.add(subscription);
    void this.probeCache();
    return () => {
      this.subscriptions.delete(subscription);
      queueMicrotask(() => {
        if (this.subscriptions.size === 0) this.dispose();
      });
    };
  };

  /** Tap on the microphone button: start a take, or end the one in progress. */
  toggle(): void {
    if (this.snapshot.stage === 'idle') this.startListening();
    else this.stopListening();
  }

  startListening(): void {
    if (this.snapshot.stage === 'idle') void this.start();
  }

  /** Ends a take and recognizes it; before the microphone is open or while recognizing, cancels. */
  stopListening(): void {
    const { stage } = this.snapshot;
    if (stage === 'listening') void this.finish();
    else if (stage === 'starting' || stage === 'transcribing') this.cancel();
  }

  clearError(): void {
    if (this.snapshot.error !== null) this.update({ error: null });
  }

  readonly confirmDownload = (): void => {
    if (this.snapshot.stage !== 'consent') return;
    this.consented = true;
    this.update({ stage: 'downloading', progress: 0, error: null });
    this.log('download confirmed');
    void this.ensureModel().then(
      () => {
        this.update({ stage: 'idle', progress: null, notice: READY_NOTICE });
      },
      () => {
        this.fail('model-load-failed');
      }
    );
  };

  readonly declineDownload = (): void => {
    if (this.snapshot.stage !== 'consent') return;
    this.log('download declined');
    this.fail('download-declined');
  };

  /** Cancels an open take or a pending consent prompt; a running model download carries on. */
  dispose(): void {
    const { stage } = this.snapshot;
    if (stage === 'starting' || stage === 'listening' || stage === 'transcribing') this.cancel();
    else if (stage === 'consent') this.update({ stage: 'idle' });
  }

  /** Diagnostics must never break a tap, so a failing logger is dropped. */
  private log(text: string): void {
    try {
      if (this.deps.log) this.deps.log(text);
      else appendVoiceDebugLog(`on-device ${text}`);
    } catch {
      // The Debug log is diagnostic only.
    }
  }

  private update(patch: Partial<OnDeviceSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const subscription of [...this.subscriptions]) subscription.notify();
  }

  private fail(code: string, cause?: unknown): void {
    const detail = cause instanceof Error ? ` ${cause.name}: ${cause.message}` : '';
    this.log(`error code=${code}${detail}`);
    this.update({
      stage: 'idle',
      progress: null,
      error: { code, message: onDeviceErrorMessage(code) },
    });
  }

  private probeCache(): Promise<void> {
    this.cacheProbe ??= this.deps.model.isCached().then(
      (cached) => {
        this.cacheState = cached ? 'cached' : 'absent';
        this.log(`model cache=${this.cacheState}`);
      },
      () => {
        this.cacheState = 'absent';
      }
    );
    return this.cacheProbe;
  }

  /** The model loads once; a failure forgets the consent, so the next tap asks again. */
  private ensureModel(): Promise<void> {
    if (this.modelReady) return Promise.resolve();
    this.modelLoad ??= this.deps.model
      .load((fraction) => {
        this.reportProgress(fraction);
      })
      .then(
        () => {
          this.modelReady = true;
          this.cacheState = 'cached';
          this.log('model ready');
        },
        (error: unknown) => {
          this.modelLoad = null;
          this.consented = false;
          this.cacheState = 'absent';
          throw error instanceof Error ? error : new Error('model load failed');
        }
      );
    return this.modelLoad;
  }

  private reportProgress(fraction: number): void {
    const { stage, progress } = this.snapshot;
    if (stage === 'downloading' && fraction > (progress ?? 0)) this.update({ progress: fraction });
  }

  private nextGeneration(): number {
    this.generation += 1;
    return this.generation;
  }

  private clearTakeTimer(): void {
    if (this.takeTimer !== null) clearTimeout(this.takeTimer);
    this.takeTimer = null;
  }

  private async start(): Promise<void> {
    const generation = this.nextGeneration();
    this.update({ stage: 'starting', error: null, notice: null, progress: null });
    await this.probeCache();
    if (generation !== this.generation) return;
    if (this.cacheState === 'absent' && !this.consented) {
      this.log('model not on this device, asking before download');
      this.update({ stage: 'consent' });
      return;
    }
    void this.ensureModel().catch(noop);
    const take = await this.openMicrophone(generation);
    if (take === null) return;
    this.take = take;
    this.update({ stage: 'listening' });
    this.takeTimer = setTimeout(() => void this.finish(), this.deps.maxTakeMs);
  }

  private async openMicrophone(generation: number): Promise<MicTake | null> {
    try {
      const take = await this.deps.capture.begin();
      if (generation === this.generation) return take;
      take.cancel();
    } catch (error) {
      if (generation === this.generation) this.fail(captureErrorCode(error), error);
    }
    return null;
  }

  private async finish(): Promise<void> {
    const { take, generation } = this;
    if (take === null) return;
    this.take = null;
    this.clearTakeTimer();
    this.update({ stage: 'transcribing' });
    try {
      const samples = await take.stop();
      if (generation !== this.generation) return;
      const verdict = judgeClip(samples);
      this.log(`take ${String(samples.length)} samples verdict=${verdict}`);
      if (verdict !== 'ok') {
        this.fail(verdict === 'silent' ? 'audio-silent' : 'no-speech');
        return;
      }
      await this.recognise(samples, generation);
    } catch (error) {
      if (generation === this.generation) this.fail('transcribe-failed', error);
    }
  }

  private async recognise(samples: Float32Array, generation: number): Promise<void> {
    const ready = await this.ensureModel().then(
      () => true,
      () => false
    );
    if (generation !== this.generation) return;
    if (!ready) {
      this.fail('model-load-failed');
      return;
    }
    const text = cleanTranscript(await this.deps.model.transcribe(samples));
    if (generation !== this.generation) return;
    if (text === '') {
      this.fail('no-speech');
      return;
    }
    this.update({ stage: 'idle' });
    this.log(`delivering ${String(text.length)} characters`);
    this.latestHandler()?.(text);
  }

  private latestHandler(): FinalHandler | undefined {
    return [...this.subscriptions].at(-1)?.onFinal;
  }

  private cancel(): void {
    this.nextGeneration();
    this.clearTakeTimer();
    this.take?.cancel();
    this.take = null;
    this.log('take cancelled');
    this.update({ stage: 'idle', progress: null });
  }
}
