import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { micCapture } from './onDeviceMicCapture';

class FakeRecorder {
  static instances: FakeRecorder[] = [];
  static constructionError: Error | null = null;
  state: 'inactive' | 'recording' = 'inactive';
  mimeType = 'audio/mp4; codecs=mp4a.40.2';
  timeslice: number | undefined;
  failOnStop = false;
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(readonly stream: unknown) {
    if (FakeRecorder.constructionError) throw FakeRecorder.constructionError;
    FakeRecorder.instances.push(this);
  }

  start(timeslice?: number): void {
    this.state = 'recording';
    this.timeslice = timeslice;
  }

  stop(): void {
    this.state = 'inactive';
    if (this.failOnStop) this.onerror?.();
    else this.onstop?.();
  }

  hear(bytes: number): void {
    this.ondataavailable?.({ data: new Blob([new Uint8Array(bytes)]) });
  }
}

const decode = vi.fn();
const closeContext = vi.fn(() => Promise.resolve());

class FakeAudioContext {
  decodeAudioData(buffer: ArrayBuffer): Promise<unknown> {
    return decode(buffer) as Promise<unknown>;
  }
  close(): Promise<void> {
    return closeContext();
  }
}

function fakeStream() {
  const track = { stop: vi.fn() };
  return { track, stream: { getTracks: () => [track] } };
}

function decoded(samples: Float32Array, sampleRate: number) {
  return Promise.resolve({ sampleRate, getChannelData: () => samples });
}

beforeEach(() => {
  FakeRecorder.instances = [];
  FakeRecorder.constructionError = null;
  decode.mockReset();
  closeContext.mockClear();
  vi.stubGlobal('MediaRecorder', FakeRecorder);
  vi.stubGlobal('AudioContext', FakeAudioContext);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubMicrophone(stream: unknown): ReturnType<typeof vi.fn> {
  const getUserMedia = vi.fn(() => Promise.resolve(stream));
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
  return getUserMedia;
}

function lastRecorder(): FakeRecorder {
  const recorder = FakeRecorder.instances.at(-1);
  if (!recorder) throw new Error('no recorder was created');
  return recorder;
}

describe('micCapture', () => {
  it('asks for one mono microphone and records in short slices', async () => {
    const { stream } = fakeStream();
    const getUserMedia = stubMicrophone(stream);
    await micCapture.begin();
    expect(getUserMedia).toHaveBeenCalledWith({ audio: { channelCount: 1 } });
    expect(lastRecorder().state).toBe('recording');
    expect(lastRecorder().timeslice).toBe(250);
  });

  it('decodes the recording, resamples it to 16 kHz and releases the microphone', async () => {
    const { stream, track } = fakeStream();
    stubMicrophone(stream);
    decode.mockReturnValue(decoded(new Float32Array(48_000).fill(0.3), 48_000));
    const take = await micCapture.begin();
    lastRecorder().hear(2048);
    const samples = await take.stop();
    expect(samples).toHaveLength(16_000);
    expect(samples[100]).toBeCloseTo(0.3, 5);
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(closeContext).toHaveBeenCalledTimes(1);
  });

  it('returns no samples when nothing was recorded', async () => {
    const { stream, track } = fakeStream();
    stubMicrophone(stream);
    const take = await micCapture.begin();
    const samples = await take.stop();
    expect(samples).toHaveLength(0);
    expect(decode).not.toHaveBeenCalled();
    expect(track.stop).toHaveBeenCalledTimes(1);
  });

  it('still finishes when the recorder reports an error on stop', async () => {
    const { stream, track } = fakeStream();
    stubMicrophone(stream);
    const take = await micCapture.begin();
    lastRecorder().failOnStop = true;
    await take.stop();
    expect(track.stop).toHaveBeenCalledTimes(1);
  });

  it('finishes at once when the recorder already stopped', async () => {
    const { stream } = fakeStream();
    stubMicrophone(stream);
    const take = await micCapture.begin();
    lastRecorder().state = 'inactive';
    await expect(take.stop()).resolves.toHaveLength(0);
  });

  it('closes the audio context even when decoding fails', async () => {
    const { stream, track } = fakeStream();
    stubMicrophone(stream);
    decode.mockRejectedValue(new Error('undecodable'));
    const take = await micCapture.begin();
    lastRecorder().hear(10);
    await expect(take.stop()).rejects.toThrow('undecodable');
    expect(closeContext).toHaveBeenCalledTimes(1);
    expect(track.stop).toHaveBeenCalledTimes(1);
  });

  it('cancels without decoding and releases the microphone', async () => {
    const { stream, track } = fakeStream();
    stubMicrophone(stream);
    const take = await micCapture.begin();
    const recorder = lastRecorder();
    take.cancel();
    expect(recorder.state).toBe('inactive');
    expect(recorder.ondataavailable).toBeNull();
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(decode).not.toHaveBeenCalled();
  });

  it('cancels a recorder that already stopped', async () => {
    const { stream, track } = fakeStream();
    stubMicrophone(stream);
    const take = await micCapture.begin();
    lastRecorder().state = 'inactive';
    take.cancel();
    expect(track.stop).toHaveBeenCalledTimes(1);
  });

  it('releases the microphone when the recorder cannot start', async () => {
    const { stream, track } = fakeStream();
    stubMicrophone(stream);
    FakeRecorder.constructionError = new Error('unsupported');
    await expect(micCapture.begin()).rejects.toThrow('unsupported');
    expect(track.stop).toHaveBeenCalledTimes(1);
  });

  it('passes on the browser error when the microphone is refused', async () => {
    vi.stubGlobal('navigator', {
      mediaDevices: { getUserMedia: () => Promise.reject(new Error('NotAllowedError')) },
    });
    await expect(micCapture.begin()).rejects.toThrow('NotAllowedError');
  });
});
