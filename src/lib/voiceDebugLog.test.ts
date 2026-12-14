import { beforeEach, describe, expect, it } from 'vitest';
import { clearDebugLog, debugEntryCategory, getDebugLog } from './debugLog';
import { VOICE_DEBUG_LABEL, appendVoiceDebugLog, quoteVoiceTranscript } from './voiceDebugLog';

beforeEach(() => {
  clearDebugLog();
});

describe('voice debug log', () => {
  it('appends under the voice-api label in the voice category', () => {
    appendVoiceDebugLog('s1 start requested');
    const log = getDebugLog();
    expect(log).toHaveLength(1);
    expect(log[0]?.label).toBe(VOICE_DEBUG_LABEL);
    expect(VOICE_DEBUG_LABEL).toBe('voice-api');
    expect(log[0] && debugEntryCategory(log[0])).toBe('voice');
  });

  it('quotes a transcript on one line, trimmed and length-capped', () => {
    expect(quoteVoiceTranscript('  select\n  kepler  ')).toBe('"select kepler"');
    const long = quoteVoiceTranscript('x'.repeat(200));
    expect(long.startsWith('"xxx')).toBe(true);
    expect(long.endsWith('…"')).toBe(true);
    expect(long.length).toBeLessThan(130);
  });
});
