import { describe, expect, it } from 'vitest';
import {
  rankVoices,
  resolveVoice,
  scoreVoice,
  voiceLabel,
  type SpeechVoiceInfo,
} from './speechVoices';

function voice(name: string, lang = 'en-US', localService = true): SpeechVoiceInfo {
  return { voiceURI: `uri:${name}`, name, lang, localService };
}

describe('scoreVoice', () => {
  it('prefers US English, then other English', () => {
    expect(scoreVoice(voice('A', 'en-US'))).toBeGreaterThan(scoreVoice(voice('A', 'en-GB')));
    expect(scoreVoice(voice('A', 'en-GB'))).toBeGreaterThan(scoreVoice(voice('A', 'fr-FR')));
  });

  it('reads Android underscore tags as English', () => {
    expect(scoreVoice(voice('A', 'en_US'))).toBe(scoreVoice(voice('A', 'en-US')));
  });

  it('prefers a voice installed on the device and a natural-sounding one', () => {
    expect(scoreVoice(voice('A', 'en-US', true))).toBeGreaterThan(
      scoreVoice(voice('A', 'en-US', false))
    );
    expect(scoreVoice(voice('Samantha'))).toBeGreaterThan(scoreVoice(voice('Plain')));
  });

  it('marks novelty and compact voices down', () => {
    expect(scoreVoice(voice('Zarvox'))).toBeLessThan(scoreVoice(voice('Plain')));
    expect(scoreVoice(voice('eSpeak English'))).toBeLessThan(scoreVoice(voice('Plain')));
  });
});

describe('rankVoices', () => {
  it('lists the best English voice first and leaves other languages out', () => {
    const ranked = rankVoices([
      voice('Zarvox'),
      voice('Amélie', 'fr-FR'),
      voice('Samantha'),
      voice('Daniel', 'en-GB'),
    ]);
    expect(ranked.map((entry) => entry.name)).toEqual(['Samantha', 'Daniel', 'Zarvox']);
  });

  it('offers every voice when the device has no English one', () => {
    const ranked = rankVoices([voice('Amélie', 'fr-FR'), voice('Hans', 'de-DE')]);
    expect(ranked.map((entry) => entry.name)).toEqual(['Amélie', 'Hans']);
  });

  it('orders equal scores by name, and an empty list stays empty', () => {
    expect(rankVoices([voice('Bea'), voice('Abe')]).map((entry) => entry.name)).toEqual([
      'Abe',
      'Bea',
    ]);
    expect(rankVoices([])).toEqual([]);
  });
});

describe('resolveVoice', () => {
  const voices = [voice('Samantha'), voice('Daniel', 'en-GB')];

  it('returns the chosen voice', () => {
    expect(resolveVoice(voices, 'uri:Daniel')?.name).toBe('Daniel');
  });

  it('falls back to the best voice when none is chosen or the chosen one is gone', () => {
    expect(resolveVoice(voices, null)?.name).toBe('Samantha');
    expect(resolveVoice(voices, 'uri:Removed')?.name).toBe('Samantha');
  });

  it('is null when the device has no voices', () => {
    expect(resolveVoice([], null)).toBeNull();
  });
});

describe('voiceLabel', () => {
  it('names the voice and its language, and flags a streamed one', () => {
    expect(voiceLabel(voice('Samantha'))).toBe('Samantha (en-US)');
    expect(voiceLabel(voice('Jenny', 'en_US', false))).toBe('Jenny (en-US, online)');
  });
});
