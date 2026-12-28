import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { clearDebugLog, getDebugLog } from '@/lib/debugLog';
import { OnDeviceVoiceController, type OnDeviceVoiceDeps } from './onDeviceVoiceController';
import type { MicTake } from './onDeviceVoiceTypes';

const AUDIBLE = new Float32Array(16_000).fill(0.2);
const SILENT = new Float32Array(16_000);
const TAP = new Float32Array(100).fill(0.2);

/** Lets every already-resolved promise chain run. */
async function settle(): Promise<void> {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
}

interface Rig {
  readonly controller: OnDeviceVoiceController;
  readonly takes: MicTake[];
  readonly capture: { begin: Mock<() => Promise<MicTake>> };
  readonly model: {
    isCached: Mock<() => Promise<boolean>>;
    load: Mock<(onProgress: (fraction: number) => void) => Promise<void>>;
    transcribe: Mock<(samples: Float32Array) => Promise<string>>;
  };
  readonly heard: string[];
  readonly logs: string[];
}

interface RigOptions {
  readonly cached?: boolean;
  readonly clip?: Float32Array;
  readonly text?: string;
  readonly deps?: Partial<OnDeviceVoiceDeps>;
}

function rig(options: RigOptions = {}): Rig {
  const takes: MicTake[] = [];
  const logs: string[] = [];
  const heard: string[] = [];
  const capture = {
    begin: vi.fn(() => {
      const take: MicTake = {
        stop: vi.fn(() => Promise.resolve(options.clip ?? AUDIBLE)),
        cancel: vi.fn(),
      };
      takes.push(take);
      return Promise.resolve(take);
    }),
  };
  const model = {
    isCached: vi.fn(() => Promise.resolve(options.cached ?? true)),
    load: vi.fn((onProgress: (fraction: number) => void) => {
      onProgress(0.4);
      return Promise.resolve();
    }),
    transcribe: vi.fn(() => Promise.resolve(options.text ?? 'what should I do next')),
  };
  const controller = new OnDeviceVoiceController({
    capture,
    model,
    supported: () => true,
    maxTakeMs: 20_000,
    log: (text) => logs.push(text),
    ...options.deps,
  });
  controller.subscribe(vi.fn(), (text) => heard.push(text));
  return { controller, takes, capture, model, heard, logs };
}

function stage(r: Rig): string {
  return r.controller.getSnapshot().stage;
}

function errorCode(r: Rig): string | undefined {
  return r.controller.getSnapshot().error?.code;
}

async function speak(r: Rig): Promise<void> {
  r.controller.toggle();
  await settle();
  r.controller.toggle();
  await settle();
}

beforeEach(() => {
  clearDebugLog();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('a take with the model already on the device', () => {
  it('records, recognizes and hands the text to the subscriber once', async () => {
    const r = rig();
    r.controller.toggle();
    expect(stage(r)).toBe('starting');
    await settle();
    expect(stage(r)).toBe('listening');
    r.controller.toggle();
    expect(stage(r)).toBe('transcribing');
    await settle();
    expect(stage(r)).toBe('idle');
    expect(r.heard).toEqual(['what should I do next']);
    expect(r.model.transcribe).toHaveBeenCalledWith(AUDIBLE);
  });

  it('opens the microphone for each take and closes the previous one', async () => {
    const r = rig();
    await speak(r);
    await speak(r);
    expect(r.capture.begin).toHaveBeenCalledTimes(2);
    expect(r.heard).toHaveLength(2);
  });

  it('loads the model once, starting while the player speaks', async () => {
    const r = rig();
    r.controller.toggle();
    await settle();
    expect(r.model.load).toHaveBeenCalledTimes(1);
    r.controller.toggle();
    await settle();
    await speak(r);
    expect(r.model.load).toHaveBeenCalledTimes(1);
  });

  it('cleans the text before handing it over', async () => {
    const r = rig({ text: ' [BLANK_AUDIO] go to Kepler ♪ ' });
    await speak(r);
    expect(r.heard).toEqual(['go to Kepler']);
  });

  it('ends a take by itself at the maximum length', async () => {
    vi.useFakeTimers();
    const r = rig();
    r.controller.toggle();
    await vi.advanceTimersByTimeAsync(0);
    expect(stage(r)).toBe('listening');
    await vi.advanceTimersByTimeAsync(20_000);
    expect(r.heard).toEqual(['what should I do next']);
    expect(stage(r)).toBe('idle');
  });

  it('delivers to the newest subscriber, so a re-render with a fresh callback keeps the take', async () => {
    const r = rig();
    const newer: string[] = [];
    r.controller.subscribe(vi.fn(), (text) => newer.push(text));
    await speak(r);
    expect(newer).toEqual(['what should I do next']);
    expect(r.heard).toEqual([]);
  });

  it('starts only from idle and stops only a take', async () => {
    const r = rig();
    r.controller.stopListening();
    expect(stage(r)).toBe('idle');
    r.controller.startListening();
    r.controller.startListening();
    await settle();
    expect(r.capture.begin).toHaveBeenCalledTimes(1);
    expect(stage(r)).toBe('listening');
  });
});

describe('the first use, before the model is on the device', () => {
  it('asks before downloading and opens no microphone', async () => {
    const r = rig({ cached: false });
    r.controller.toggle();
    await settle();
    expect(stage(r)).toBe('consent');
    expect(r.capture.begin).not.toHaveBeenCalled();
    expect(r.model.load).not.toHaveBeenCalled();
  });

  it('downloads after consent, reports progress, and is ready for the next tap', async () => {
    let finish = (): void => undefined;
    const r = rig({ cached: false });
    r.model.load.mockImplementation((onProgress: (fraction: number) => void) => {
      onProgress(0.25);
      onProgress(0.1);
      return new Promise<void>((resolve) => {
        finish = resolve;
      });
    });
    r.controller.toggle();
    await settle();
    r.controller.confirmDownload();
    expect(stage(r)).toBe('downloading');
    expect(r.controller.getSnapshot().progress).toBe(0.25);
    finish();
    await settle();
    expect(stage(r)).toBe('idle');
    expect(r.controller.getSnapshot().notice).toContain('ready');
    await speak(r);
    expect(r.heard).toEqual(['what should I do next']);
    expect(r.model.load).toHaveBeenCalledTimes(1);
  });

  it('keeps the player in the text bar with a clear note after "Not now"', async () => {
    const r = rig({ cached: false });
    r.controller.toggle();
    await settle();
    r.controller.declineDownload();
    expect(stage(r)).toBe('idle');
    expect(errorCode(r)).toBe('download-declined');
    expect(r.controller.getSnapshot().error?.message).toContain('50 MB');
    expect(r.model.load).not.toHaveBeenCalled();
  });

  it('reports a failed download and asks again on the next tap', async () => {
    const r = rig({ cached: false });
    r.model.load.mockRejectedValueOnce(new Error('offline'));
    r.controller.toggle();
    await settle();
    r.controller.confirmDownload();
    await settle();
    expect(stage(r)).toBe('idle');
    expect(errorCode(r)).toBe('model-load-failed');
    r.controller.toggle();
    await settle();
    expect(stage(r)).toBe('consent');
  });

  it('treats an unreadable cache as an empty one', async () => {
    const r = rig();
    r.model.isCached.mockRejectedValue(new Error('no cache api'));
    const fresh = new OnDeviceVoiceController({
      capture: r.capture,
      model: r.model,
      supported: () => true,
      maxTakeMs: 1000,
      log: vi.fn(),
    });
    fresh.toggle();
    await settle();
    expect(fresh.getSnapshot().stage).toBe('consent');
  });

  it('ignores consent answers when nothing was asked', () => {
    const r = rig();
    r.controller.confirmDownload();
    r.controller.declineDownload();
    expect(stage(r)).toBe('idle');
    expect(errorCode(r)).toBeUndefined();
  });

  it('drops a pending question when the chat goes away', async () => {
    const r = rig({ cached: false });
    r.controller.toggle();
    await settle();
    r.controller.dispose();
    expect(stage(r)).toBe('idle');
  });

  it('ignores download progress outside a download', async () => {
    const r = rig();
    r.controller.toggle();
    await settle();
    expect(r.controller.getSnapshot().progress).toBeNull();
  });
});

describe('microphone and recognition failures', () => {
  it.each([
    ['NotAllowedError', 'not-allowed'],
    ['SecurityError', 'not-allowed'],
    ['NotFoundError', 'audio-capture'],
    ['OverconstrainedError', 'audio-capture'],
    ['AbortError', 'start-failed'],
  ])('maps a %s from the microphone to %s', async (name, code) => {
    const r = rig();
    r.capture.begin.mockRejectedValueOnce(Object.assign(new Error(name), { name }));
    r.controller.toggle();
    await settle();
    expect(stage(r)).toBe('idle');
    expect(errorCode(r)).toBe(code);
  });

  it('says so when the microphone delivered silence', async () => {
    const r = rig({ clip: SILENT });
    await speak(r);
    expect(errorCode(r)).toBe('audio-silent');
    expect(r.controller.getSnapshot().error?.message).toContain('Bluetooth');
    expect(r.model.transcribe).not.toHaveBeenCalled();
  });

  it('does not recognize a tap too short to be speech', async () => {
    const r = rig({ clip: TAP });
    await speak(r);
    expect(errorCode(r)).toBe('no-speech');
    expect(r.model.transcribe).not.toHaveBeenCalled();
  });

  it('reports no speech when the model hears only noise', async () => {
    const r = rig({ text: '[BLANK_AUDIO]' });
    await speak(r);
    expect(errorCode(r)).toBe('no-speech');
    expect(r.heard).toEqual([]);
  });

  it('retries a model load that failed while the player was speaking', async () => {
    const r = rig();
    r.model.load.mockRejectedValueOnce(new Error('network blip'));
    await speak(r);
    expect(r.heard).toEqual(['what should I do next']);
    expect(r.model.load).toHaveBeenCalledTimes(2);
  });

  it('reports a recognition failure', async () => {
    const r = rig();
    r.model.transcribe.mockRejectedValueOnce(new Error('wasm out of memory'));
    await speak(r);
    expect(errorCode(r)).toBe('transcribe-failed');
  });

  it('reports a model that fails to load after the take, and asks before another download', async () => {
    const r = rig();
    r.model.load.mockRejectedValue(new Error('library unreachable'));
    await speak(r);
    expect(errorCode(r)).toBe('model-load-failed');
    r.controller.toggle();
    await settle();
    expect(stage(r)).toBe('consent');
  });

  it('reports a take that fails while stopping', async () => {
    const r = rig();
    r.controller.toggle();
    await settle();
    vi.mocked(r.takes[0]?.stop ?? vi.fn()).mockRejectedValueOnce(new Error('decode failed'));
    r.controller.toggle();
    await settle();
    expect(errorCode(r)).toBe('transcribe-failed');
  });

  it('clears the error on request', async () => {
    const r = rig({ clip: SILENT });
    await speak(r);
    r.controller.clearError();
    expect(r.controller.getSnapshot().error).toBeNull();
    r.controller.clearError();
    expect(r.controller.getSnapshot().error).toBeNull();
  });

  it('clears the last error when a new take starts', async () => {
    const r = rig({ clip: SILENT });
    await speak(r);
    r.controller.toggle();
    expect(r.controller.getSnapshot().error).toBeNull();
    await settle();
  });
});

describe('cancelling', () => {
  it('releases a microphone that opens after the player already cancelled', async () => {
    const r = rig();
    let open: (take: MicTake) => void = () => undefined;
    r.capture.begin.mockImplementationOnce(
      () =>
        new Promise<MicTake>((resolve) => {
          open = resolve;
        })
    );
    r.controller.toggle();
    await settle();
    r.controller.toggle();
    expect(stage(r)).toBe('idle');
    const late: MicTake = { stop: vi.fn(), cancel: vi.fn() };
    open(late);
    await settle();
    expect(late.cancel).toHaveBeenCalledTimes(1);
    expect(stage(r)).toBe('idle');
  });

  it('drops the result of a take cancelled while recognizing', async () => {
    const r = rig();
    let done: (text: string) => void = () => undefined;
    r.model.transcribe.mockImplementationOnce(
      () =>
        new Promise<string>((resolve) => {
          done = resolve;
        })
    );
    r.controller.toggle();
    await settle();
    r.controller.toggle();
    await settle();
    expect(stage(r)).toBe('transcribing');
    r.controller.toggle();
    expect(stage(r)).toBe('idle');
    done('go to Kepler');
    await settle();
    expect(r.heard).toEqual([]);
  });

  it('discards a take that is still being recorded when the chat goes away', async () => {
    const r = rig();
    r.controller.toggle();
    await settle();
    r.controller.dispose();
    expect(r.takes[0]?.cancel).toHaveBeenCalledTimes(1);
    expect(stage(r)).toBe('idle');
  });

  it('cancels when the last subscription leaves, but not when it is replaced in the same commit', async () => {
    const r = rig();
    r.controller.toggle();
    await settle();
    const replacement = r.controller.subscribe(vi.fn());
    await settle();
    expect(stage(r)).toBe('listening');
    const leave = r.controller.subscribe(vi.fn());
    leave();
    replacement();
    await settle();
    expect(stage(r)).toBe('listening');
  });

  it('leaves a take alone while another screen still listens', async () => {
    const solo = new OnDeviceVoiceController({
      capture: { begin: () => Promise.resolve({ stop: vi.fn(), cancel: vi.fn() }) },
      model: {
        isCached: () => Promise.resolve(true),
        load: () => Promise.resolve(),
        transcribe: () => Promise.resolve(''),
      },
      supported: () => true,
      maxTakeMs: 1000,
      log: vi.fn(),
    });
    const leave = solo.subscribe(vi.fn());
    solo.toggle();
    await settle();
    leave();
    await settle();
    expect(solo.getSnapshot().stage).toBe('idle');
  });
});

describe('diagnostics', () => {
  it('writes to the Voice API debug log by default', async () => {
    const r = rig({ deps: { log: undefined } });
    await speak(r);
    const lines = getDebugLog()
      .filter((entry) => entry.label === 'voice-api')
      .map((entry) => entry.text);
    expect(lines.some((line) => line.includes('on-device model cache=cached'))).toBe(true);
    expect(lines.some((line) => line.includes('on-device delivering'))).toBe(true);
  });

  it('keeps working when the logger throws', async () => {
    const r = rig({
      deps: {
        log: () => {
          throw new Error('log full');
        },
      },
    });
    await speak(r);
    expect(r.heard).toEqual(['what should I do next']);
  });

  it('reports the support flag it was given', () => {
    expect(rig().controller.supported).toBe(true);
    expect(rig({ deps: { supported: () => false } }).controller.supported).toBe(false);
  });
});
