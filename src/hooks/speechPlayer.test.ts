import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSpeechPlayer, type SpeechRequest } from './speechPlayer';

class FakeUtterance {
  voice: unknown = null;
  lang = '';
  rate = 1;
  pitch = 1;
  volume = 1;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(readonly text: string) {}
}

const SAMANTHA = { voiceURI: 'uri:samantha', lang: 'en-US' };

function setup() {
  const queued: FakeUtterance[] = [];
  const synth = {
    speak: vi.fn((utterance: SpeechSynthesisUtterance) => {
      queued.push(utterance as unknown as FakeUtterance);
    }),
    cancel: vi.fn(),
    getVoices: () => [SAMANTHA as SpeechSynthesisVoice],
  };
  const player = createSpeechPlayer({
    synth,
    createUtterance: (text) => new FakeUtterance(text) as unknown as SpeechSynthesisUtterance,
  });
  const last = (): FakeUtterance => {
    const utterance = queued.at(-1);
    if (!utterance) throw new Error('nothing was spoken');
    return utterance;
  };
  return { player, synth, queued, last };
}

const REQUEST: SpeechRequest = {
  chunks: ['One.', 'Two.', 'Three.'],
  voiceUri: 'uri:samantha',
  rate: 1.2,
  pitch: 0.9,
};

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('createSpeechPlayer', () => {
  it('speaks the chunks one after another with the chosen voice, rate and pitch', () => {
    const { player, queued, last } = setup();
    player.speak(REQUEST);
    expect(queued.map((utterance) => utterance.text)).toEqual(['One.']);
    expect(last()).toMatchObject({ voice: SAMANTHA, lang: 'en-US', rate: 1.2, pitch: 0.9 });
    last().onend?.();
    last().onend?.();
    expect(queued.map((utterance) => utterance.text)).toEqual(['One.', 'Two.', 'Three.']);
  });

  it('is speaking from the request until its last chunk ends, and tells subscribers', () => {
    const { player, last } = setup();
    const listener = vi.fn();
    const unsubscribe = player.subscribe(listener);
    expect(player.isSpeaking()).toBe(false);
    player.speak({ ...REQUEST, chunks: ['Only.'] });
    expect(player.isSpeaking()).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
    last().onend?.();
    expect(player.isSpeaking()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    player.speak({ ...REQUEST, chunks: ['Again.'] });
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('leaves the voice to the browser, in English, when none is chosen or it is gone', () => {
    const { player, last } = setup();
    player.speak({ ...REQUEST, voiceUri: null });
    expect(last().voice).toBeNull();
    expect(last().lang).toBe('en-US');
    player.speak({ ...REQUEST, voiceUri: 'uri:removed' });
    expect(last().voice).toBeNull();
  });

  it('cuts off the earlier reply when a new one starts', () => {
    const { player, synth, queued } = setup();
    player.speak(REQUEST);
    const first = queued[0];
    player.speak({ ...REQUEST, chunks: ['Fresh.'] });
    expect(synth.cancel).toHaveBeenCalledTimes(2);
    first.onend?.();
    expect(queued.map((utterance) => utterance.text)).toEqual(['One.', 'Fresh.']);
  });

  it('stops for good on cancel, ignoring the utterance that was in flight', () => {
    const { player, synth, queued } = setup();
    player.speak(REQUEST);
    player.cancel();
    expect(player.isSpeaking()).toBe(false);
    expect(synth.cancel).toHaveBeenCalled();
    queued[0].onend?.();
    expect(queued).toHaveLength(1);
  });

  it('says nothing for a request with no chunks', () => {
    const { player, synth } = setup();
    player.speak({ ...REQUEST, chunks: [] });
    expect(player.isSpeaking()).toBe(false);
    expect(synth.speak).not.toHaveBeenCalled();
  });

  it('gives up on the reply when the browser reports an error', () => {
    const { player, queued, last } = setup();
    player.speak(REQUEST);
    last().onerror?.();
    expect(player.isSpeaking()).toBe(false);
    last().onend?.();
    expect(queued).toHaveLength(1);
  });

  it('moves on when the browser never reports the end of a chunk', () => {
    const { player, queued, last } = setup();
    player.speak(REQUEST);
    vi.advanceTimersByTime(8_000);
    expect(queued.map((utterance) => utterance.text)).toEqual(['One.', 'Two.']);
    queued[0].onend?.();
    expect(queued).toHaveLength(2);
    last().onend?.();
    expect(queued).toHaveLength(3);
  });

  it('waits longer for a long chunk at a slow rate before moving on', () => {
    const { player, queued } = setup();
    const long = 'word '.repeat(60).trim();
    player.speak({ ...REQUEST, chunks: [long, 'Next.'], rate: 0.7 });
    vi.advanceTimersByTime(8_000);
    expect(queued).toHaveLength(1);
    vi.advanceTimersByTime(60_000);
    expect(queued).toHaveLength(2);
  });

  it('plays one silent utterance to unlock speech, after stopping whatever was playing', () => {
    const { player, synth, last } = setup();
    player.speak(REQUEST);
    player.prime();
    expect(synth.cancel).toHaveBeenCalledTimes(2);
    expect(last().volume).toBe(0);
    expect(player.isSpeaking()).toBe(false);
  });
});
