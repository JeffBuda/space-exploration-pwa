import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MockSpeechRecognition } from '@/test/mockSpeechRecognition';
import { useVoiceInput } from './useVoiceInput';

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/159.0 Mobile/15E148 Safari/604.1';

function stubIosCapabilities(): void {
  vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(IPHONE);
  vi.stubGlobal('MediaRecorder', vi.fn());
  Object.defineProperty(window.navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: vi.fn() },
  });
}

beforeEach(() => {
  vi.stubGlobal('SpeechRecognition', MockSpeechRecognition);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(window.navigator, 'mediaDevices');
  window.history.replaceState({}, '', '/');
});

describe('useVoiceInput', () => {
  it('uses Web Speech outside iOS', () => {
    const { result } = renderHook(() => useVoiceInput());
    expect(result.current.isSupported).toBe(true);
    expect(result.current.onDevice).toBeUndefined();
  });

  it('uses on-device recognition on an iPhone, asking before the first download', async () => {
    stubIosCapabilities();
    const { result } = renderHook(() => useVoiceInput());
    expect(result.current.onDevice?.stage).toBe('idle');
    expect(result.current.isSupported).toBe(true);
    await act(() => {
      result.current.toggleListening();
      return Promise.resolve();
    });
    expect(result.current.onDevice?.stage).toBe('consent');
    act(() => {
      result.current.onDevice?.declineDownload();
    });
    expect(result.current.errorCode).toBe('download-declined');
    expect(MockSpeechRecognition.instances).toHaveLength(0);
  });

  it('falls back to Web Speech on an iPhone that cannot record', () => {
    vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(IPHONE);
    const { result } = renderHook(() => useVoiceInput());
    expect(result.current.onDevice).toBeUndefined();
  });

  it('can be forced on a desktop browser with ?voice=on-device', () => {
    stubIosCapabilities();
    vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (X11; Linux)');
    window.history.replaceState({}, '', '/?voice=on-device');
    const { result } = renderHook(() => useVoiceInput());
    expect(result.current.onDevice).toBeDefined();
  });
});
