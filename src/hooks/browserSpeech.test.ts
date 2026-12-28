import { afterEach, describe, expect, it, vi } from 'vitest';
import { createVoiceSource } from './browserSpeech';

type VoiceHost = Parameters<typeof createVoiceSource>[0];

function voice(uri: string): SpeechSynthesisVoice {
  return { voiceURI: uri, name: uri, lang: 'en-US', localService: true } as SpeechSynthesisVoice;
}

function fakeHost(initial: SpeechSynthesisVoice[]) {
  let installed = initial;
  const listeners = new Set<() => void>();
  const host = {
    getVoices: () => installed,
    addEventListener: (_type: string, listener: () => void) => {
      listeners.add(listener);
    },
    removeEventListener: (_type: string, listener: () => void) => {
      listeners.delete(listener);
    },
  } as unknown as VoiceHost;
  return {
    host,
    listeners,
    install: (next: SpeechSynthesisVoice[]) => {
      installed = next;
      listeners.forEach((listener) => {
        listener();
      });
    },
  };
}

describe('createVoiceSource', () => {
  it('lists the installed voices with just the facts StarBot uses', () => {
    const { host } = fakeHost([voice('a')]);
    expect(createVoiceSource(host).getSnapshot()).toEqual([
      { voiceURI: 'a', name: 'a', lang: 'en-US', localService: true },
    ]);
  });

  it('returns the same array until the installed voices change', () => {
    const { host, install } = fakeHost([voice('a')]);
    const source = createVoiceSource(host);
    const first = source.getSnapshot();
    expect(source.getSnapshot()).toBe(first);
    install([voice('a'), voice('b')]);
    expect(source.getSnapshot()).not.toBe(first);
    expect(source.getSnapshot()).toHaveLength(2);
  });

  it('starts empty when the browser has not loaded its voices yet, then wakes subscribers', () => {
    const { host, install } = fakeHost([]);
    const source = createVoiceSource(host);
    const listener = vi.fn();
    const unsubscribe = source.subscribe(listener);
    expect(source.getSnapshot()).toEqual([]);
    install([voice('late')]);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(source.getSnapshot()).toHaveLength(1);
    unsubscribe();
    install([]);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe('browserSpeech', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('is absent where the browser has no speech synthesis', async () => {
    vi.stubGlobal('window', {});
    const { browserSpeech } = await import('./browserSpeech');
    expect(browserSpeech()).toBeNull();
  });

  it('is absent outside a browser', async () => {
    const { browserSpeech } = await import('./browserSpeech');
    expect(browserSpeech()).toBeNull();
  });

  it('is absent when the browser cannot build an utterance', async () => {
    vi.stubGlobal('window', { speechSynthesis: {} });
    const { browserSpeech } = await import('./browserSpeech');
    expect(browserSpeech()).toBeNull();
  });

  it('builds one shared player over the browser synthesis', async () => {
    const spoken: string[] = [];
    class Utterance {
      constructor(readonly text: string) {}
    }
    const synth = {
      speak: (utterance: Utterance) => spoken.push(utterance.text),
      cancel: vi.fn(),
      getVoices: () => [],
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    vi.stubGlobal('window', { speechSynthesis: synth });
    vi.stubGlobal('SpeechSynthesisUtterance', Utterance);
    const { browserSpeech } = await import('./browserSpeech');
    const speech = browserSpeech();
    expect(speech).not.toBeNull();
    expect(browserSpeech()).toBe(speech);
    speech?.player.speak({ chunks: ['Hello.'], voiceUri: null, rate: 1, pitch: 1 });
    expect(spoken).toEqual(['Hello.']);
    expect(speech?.voices.getSnapshot()).toEqual([]);
  });
});
