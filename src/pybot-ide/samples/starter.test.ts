import { describe, expect, it } from 'vitest';
import { BLANK_CUSTOM_SCRIPT_SOURCE } from '@/lib/pybotPresets';
import { checkSource } from '@/pybot/check/check';
import { STARTER_SOURCE } from './starter';

const LF = (text: string): string => text.split('\r\n').join('\n');

describe('starter script', () => {
  it('passes Check as a valid PyBot program, so the first screen shows no problems', () => {
    expect(checkSource(STARTER_SOURCE).ok).toBe(true);
  });

  it('is the default AutoPylot script the game gives a new custom script', () => {
    expect(LF(STARTER_SOURCE)).toBe(BLANK_CUSTOM_SCRIPT_SOURCE);
  });

  it('passes Check with CRLF line endings, so a Windows checkout of the sample does not fail Check', () => {
    const crlf = LF(STARTER_SOURCE).split('\n').join('\r\n');
    expect(checkSource(crlf).ok).toBe(true);
  });
});
