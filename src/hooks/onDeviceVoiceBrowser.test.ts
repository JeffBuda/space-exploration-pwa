import { afterEach, describe, expect, it, vi } from 'vitest';
import { readVoiceEnvironment, sharedOnDeviceVoice } from './onDeviceVoiceBrowser';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('readVoiceEnvironment', () => {
  it('reads as a browser that cannot record when there is no location, as in a server render', () => {
    const env = readVoiceEnvironment();
    expect(env.canRecordAudio).toBe(false);
    expect(env.canRunWasm).toBe(false);
    expect(env.search).toBe('');
  });

  it('reports a browser that can record and run WebAssembly', () => {
    vi.stubGlobal('location', { search: '?voice=on-device' });
    vi.stubGlobal('navigator', {
      userAgent: 'Mozilla/5.0 (iPhone)',
      maxTouchPoints: 5,
      mediaDevices: { getUserMedia: vi.fn() },
    });
    vi.stubGlobal('MediaRecorder', vi.fn());
    expect(readVoiceEnvironment()).toEqual({
      userAgent: 'Mozilla/5.0 (iPhone)',
      maxTouchPoints: 5,
      search: '?voice=on-device',
      canRecordAudio: true,
      canRunWasm: true,
    });
  });

  it('cannot record without a microphone API, as on an insecure page', () => {
    vi.stubGlobal('location', { search: '' });
    vi.stubGlobal('navigator', { userAgent: 'x', maxTouchPoints: 0 });
    vi.stubGlobal('MediaRecorder', vi.fn());
    expect(readVoiceEnvironment().canRecordAudio).toBe(false);
  });
});

describe('sharedOnDeviceVoice', () => {
  it('is one controller for the whole page, supported only where recording works', () => {
    const controller = sharedOnDeviceVoice();
    expect(sharedOnDeviceVoice()).toBe(controller);
    expect(controller.supported).toBe(false);
  });
});
