import { describe, expect, it } from 'vitest';
import { cleanTranscript, extractTranscriptText } from './voiceTranscript';

describe('extractTranscriptText', () => {
  it('reads a single result and the first of a list', () => {
    expect(extractTranscriptText({ text: ' buy iron ' })).toBe(' buy iron ');
    expect(extractTranscriptText([{ text: 'sell gold' }, { text: 'ignored' }])).toBe('sell gold');
  });

  it('reads anything unexpected as no speech', () => {
    expect(extractTranscriptText(null)).toBe('');
    expect(extractTranscriptText([])).toBe('');
    expect(extractTranscriptText('text')).toBe('');
    expect(extractTranscriptText({ text: 5 })).toBe('');
  });
});

describe('cleanTranscript', () => {
  it('trims and collapses whitespace', () => {
    expect(cleanTranscript('  what   should\n I do  next ')).toBe('what should I do next');
  });

  it('keeps what the speaker said, punctuation included', () => {
    expect(cleanTranscript('Buy three iron, then sell two gold.')).toBe(
      'Buy three iron, then sell two gold.'
    );
  });

  it('removes caption tags and music notes Whisper writes for non-speech', () => {
    expect(cleanTranscript('[BLANK_AUDIO]')).toBe('');
    expect(cleanTranscript('(music) ♪ go to Kepler ♪')).toBe('go to Kepler');
    expect(cleanTranscript('*sighs* status')).toBe('status');
  });

  it('keeps text after an unclosed bracket, however many there are', () => {
    expect(cleanTranscript('go to [Kepler')).toBe('go to [Kepler');
    expect(cleanTranscript('['.repeat(20_000))).toHaveLength(20_000);
  });

  it('drops the lone filler Whisper invents for silence', () => {
    expect(cleanTranscript('you')).toBe('');
    expect(cleanTranscript(' You. ')).toBe('');
    expect(cleanTranscript('Bye.')).toBe('');
  });

  it('keeps real sentences that contain those words', () => {
    expect(cleanTranscript('thank you')).toBe('thank you');
    expect(cleanTranscript('you are here')).toBe('you are here');
  });
});
