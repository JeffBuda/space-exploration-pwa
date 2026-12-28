import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { BrowserSpeech } from './browserSpeech';
import { SPEECH_OUTPUT_PREFS_STORAGE_KEY } from '@/lib/speechOutputPrefs';
import type { SpeechVoiceInfo } from '@/lib/speechVoices';
import { useVoiceOutput } from './useVoiceOutput';

const SAMANTHA: SpeechVoiceInfo = {
  voiceURI: 'uri:samantha',
  name: 'Samantha',
  lang: 'en-US',
  localService: true,
};
const DANIEL: SpeechVoiceInfo = {
  voiceURI: 'uri:daniel',
  name: 'Daniel',
  lang: 'en-GB',
  localService: true,
};

function fakeSpeech(voices: readonly SpeechVoiceInfo[] = [DANIEL, SAMANTHA]) {
  let speaking = false;
  const listeners = new Set<() => void>();
  const player = {
    speak: vi.fn(),
    cancel: vi.fn(),
    prime: vi.fn(),
    isSpeaking: () => speaking,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
  const speech: BrowserSpeech = {
    player,
    voices: { subscribe: () => () => undefined, getSnapshot: () => voices },
  };
  return {
    speech,
    player,
    setSpeaking: (next: boolean) => {
      speaking = next;
      listeners.forEach((listener) => {
        listener();
      });
    },
  };
}

function stored(): unknown {
  return JSON.parse(window.localStorage.getItem(SPEECH_OUTPUT_PREFS_STORAGE_KEY) ?? 'null');
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  window.localStorage.clear();
});

describe('useVoiceOutput', () => {
  it('starts with voice replies off and the best voice as Automatic', () => {
    const { speech } = fakeSpeech();
    const { result } = renderHook(() => useVoiceOutput(speech));
    const { control } = result.current;
    expect(control.supported).toBe(true);
    expect(control.enabled).toBe(false);
    expect(control.voices.map((voice) => voice.name)).toEqual(['Samantha', 'Daniel']);
    expect(control.automaticVoice?.name).toBe('Samantha');
  });

  it('reads the saved choices when it opens', () => {
    window.localStorage.setItem(
      SPEECH_OUTPUT_PREFS_STORAGE_KEY,
      JSON.stringify({ enabled: true, voiceUri: 'uri:daniel', rate: 1.3, pitch: 0.8 })
    );
    const { speech } = fakeSpeech();
    const { result } = renderHook(() => useVoiceOutput(speech));
    expect(result.current.control.prefs).toEqual({
      enabled: true,
      voiceUri: 'uri:daniel',
      rate: 1.3,
      pitch: 0.8,
    });
  });

  it('says nothing while voice replies are off', () => {
    const { speech, player } = fakeSpeech();
    const { result } = renderHook(() => useVoiceOutput(speech));
    act(() => {
      result.current.speakReplies(['Ship status: all well.']);
    });
    expect(player.speak).not.toHaveBeenCalled();
  });

  it('turning voice replies on is saved and spoken at once, inside the tap', () => {
    const { speech, player } = fakeSpeech();
    const { result } = renderHook(() => useVoiceOutput(speech));
    act(() => {
      result.current.control.onEnabledChange(true);
    });
    expect(result.current.control.enabled).toBe(true);
    expect(stored()).toMatchObject({ enabled: true });
    expect(player.speak).toHaveBeenCalledWith({
      chunks: ['Voice replies on.'],
      voiceUri: 'uri:samantha',
      rate: 1,
      pitch: 1,
    });
  });

  it('reads the replies of a command aloud, joined, when voice replies are on', () => {
    const { speech, player } = fakeSpeech();
    const { result } = renderHook(() => useVoiceOutput(speech));
    act(() => {
      result.current.control.onEnabledChange(true);
    });
    player.speak.mockClear();
    act(() => {
      result.current.speakReplies(['Mars **scanned**.', 'Hull at 94%.']);
    });
    expect(player.speak).toHaveBeenCalledWith(
      expect.objectContaining({ chunks: ['Mars scanned.', 'Hull at 94%.'] })
    );
    act(() => {
      result.current.speakReplies([]);
    });
    expect(player.speak).toHaveBeenCalledTimes(1);
  });

  it('turning voice replies off stops the voice and is saved', () => {
    const { speech, player } = fakeSpeech();
    const { result } = renderHook(() => useVoiceOutput(speech));
    act(() => {
      result.current.control.onEnabledChange(true);
    });
    act(() => {
      result.current.control.onEnabledChange(false);
    });
    expect(player.cancel).toHaveBeenCalledTimes(1);
    expect(stored()).toMatchObject({ enabled: false });
  });

  it('choosing a voice previews it and keeps it; Automatic clears the choice', () => {
    const { speech, player } = fakeSpeech();
    const { result } = renderHook(() => useVoiceOutput(speech));
    act(() => {
      result.current.control.onVoiceChange('uri:daniel');
    });
    expect(stored()).toMatchObject({ voiceUri: 'uri:daniel' });
    expect(player.speak).toHaveBeenLastCalledWith(
      expect.objectContaining({ voiceUri: 'uri:daniel' })
    );
    act(() => {
      result.current.control.onVoiceChange(null);
    });
    expect(stored()).toMatchObject({ voiceUri: null });
    expect(player.speak).toHaveBeenLastCalledWith(
      expect.objectContaining({ voiceUri: 'uri:samantha' })
    );
  });

  it('keeps rate and pitch within their range and saves them without speaking', () => {
    const { speech, player } = fakeSpeech();
    const { result } = renderHook(() => useVoiceOutput(speech));
    act(() => {
      result.current.control.onRateChange(9);
    });
    act(() => {
      result.current.control.onPitchChange(0.1);
    });
    expect(result.current.control.prefs).toMatchObject({ rate: 1.5, pitch: 0.7 });
    expect(stored()).toMatchObject({ rate: 1.5, pitch: 0.7 });
    expect(player.speak).not.toHaveBeenCalled();
  });

  it('Test voice speaks a sample with the current settings, even while replies are off', () => {
    const { speech, player } = fakeSpeech();
    const { result } = renderHook(() => useVoiceOutput(speech));
    act(() => {
      result.current.control.onRateChange(1.2);
    });
    act(() => {
      result.current.control.onTest();
    });
    expect(player.speak).toHaveBeenCalledWith(
      expect.objectContaining({ chunks: ['This is how StarBot will sound.'], rate: 1.2 })
    );
  });

  it('Stop cuts the voice off, and the speaking flag follows the player', () => {
    const { speech, player, setSpeaking } = fakeSpeech();
    const { result } = renderHook(() => useVoiceOutput(speech));
    expect(result.current.control.speaking).toBe(false);
    act(() => {
      setSpeaking(true);
    });
    expect(result.current.control.speaking).toBe(true);
    act(() => {
      result.current.control.onStop();
    });
    expect(player.cancel).toHaveBeenCalledTimes(1);
  });

  it('quiets StarBot and unlocks speech when the microphone is tapped, only while replies are on', () => {
    const { speech, player } = fakeSpeech();
    const { result } = renderHook(() => useVoiceOutput(speech));
    act(() => {
      result.current.control.onListenStart();
    });
    expect(player.prime).not.toHaveBeenCalled();
    act(() => {
      result.current.control.onEnabledChange(true);
    });
    act(() => {
      result.current.control.onListenStart();
    });
    expect(player.prime).toHaveBeenCalledTimes(1);
  });

  it('uses the default voice when the device lists none yet', () => {
    const { speech, player } = fakeSpeech([]);
    const { result } = renderHook(() => useVoiceOutput(speech));
    expect(result.current.control.automaticVoice).toBeNull();
    act(() => {
      result.current.control.onTest();
    });
    expect(player.speak).toHaveBeenCalledWith(expect.objectContaining({ voiceUri: null }));
  });

  it('is unsupported, and quietly does nothing, in a browser without speech', () => {
    const { result } = renderHook(() => useVoiceOutput(null));
    const { control } = result.current;
    expect(control.supported).toBe(false);
    expect(control.speaking).toBe(false);
    expect(control.voices).toEqual([]);
    act(() => {
      control.onTest();
      control.onStop();
      control.onListenStart();
      control.onEnabledChange(true);
    });
    act(() => {
      result.current.speakReplies(['Hello.']);
    });
    expect(result.current.control.enabled).toBe(true);
  });

  it('still works when storage is unavailable', () => {
    const { speech } = fakeSpeech();
    const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { result } = renderHook(() => useVoiceOutput(speech));
    act(() => {
      result.current.control.onEnabledChange(true);
    });
    expect(result.current.control.enabled).toBe(true);
    getItem.mockRestore();
    setItem.mockRestore();
  });
});
