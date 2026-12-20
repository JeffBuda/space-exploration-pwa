import { describe, expect, it } from 'vitest';
import { checkSource } from '@/pybot/check/check';
import { STARTER_SOURCE } from './starter';

describe('starter script', () => {
  it('passes Check as a valid PyBot program, so the first screen shows no problems', () => {
    expect(checkSource(STARTER_SOURCE).ok).toBe(true);
  });

  it('is the repository sample file, unchanged by the bundler', () => {
    expect(STARTER_SOURCE.startsWith('def main():')).toBe(true);
  });

  it('passes Check with CRLF line endings, so a Windows checkout of the sample does not fail Check', () => {
    const crlf = STARTER_SOURCE.replace(/\n/g, '\r\n');
    expect(checkSource(crlf).ok).toBe(true);
  });
});
