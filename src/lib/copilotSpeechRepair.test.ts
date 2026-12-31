/**
 * How speech recognition writes a short order: spelled out letter by letter, corrected out
 * loud, or said twice. Each repair touches command words only, so names and numbers survive.
 */
import { describe, expect, it } from 'vitest';
import {
  joinSpelledLetters,
  keepCorrection,
  mergeRepeatedCommand,
  repairSpokenLine,
} from './copilotSpeechRepair';

describe('joinSpelledLetters', () => {
  it.each([
    ['P-O-R-T.', 'port.'],
    ['P-O-R-T', 'port'],
    ['p o r t', 'port'],
    ['P. O. R. T.', 'port.'],
    ["So again, I'm the little P-O-R-T.", "So again, I'm the little port."],
    ['S-C-A-N the system', 'scan the system'],
    ['i p o r t', 'i port'],
  ])('rebuilds "%s" as "%s"', (heard, line) => {
    expect(joinSpelledLetters(heard)).toBe(line);
  });

  it.each([
    'Hawking C-1',
    'select C one',
    'a b c',
    'mine F-E',
    'e-mail',
    'K-E-P-L-E-R',
    'I want to go',
  ])('leaves "%s" as it was', (line) => {
    expect(joinSpelledLetters(line)).toBe(line);
  });
});

describe('keepCorrection', () => {
  it.each([
    ['I said port PORT, not court.', 'port PORT'],
    ['I said port, not court', 'port'],
    ['No, I meant scan rather than scam', 'scan'],
    ['Like I said, status', 'status'],
    ['I said port.', 'port.'],
    ['I said status instead of stats', 'status'],
  ])('keeps what was meant in "%s"', (line, kept) => {
    expect(keepCorrection(line)).toBe(kept);
  });

  it.each([
    'mine iron, not gold',
    'scan, not warp',
    'I said',
    'I said, not court',
    'port, not court',
  ])('cuts nothing from "%s", which is not a correction of the last attempt', (line) => {
    expect(keepCorrection(line)).toBe(line);
  });
});

describe('mergeRepeatedCommand', () => {
  it.each([
    ['port PORT', 'port'],
    ['port, port', 'port'],
    ['scan scan scan', 'scan'],
  ])('merges "%s" into "%s"', (line, merged) => {
    expect(mergeRepeatedCommand(line)).toBe(merged);
  });

  it.each(['select Hawking C one one', 'buy 3 3 iron', 'iron iron', 'go go'])(
    'keeps "%s": the repeat is not a command word',
    (line) => {
      expect(mergeRepeatedCommand(line)).toBe(line);
    }
  );
});

describe('repairSpokenLine', () => {
  it.each([
    ['I said port PORT, not court.', 'port'],
    ["So again, I'm the little P-O-R-T.", "So again, I'm the little port."],
    ['I said P-O-R-T, not court', 'port'],
  ])('repairs "%s" to "%s"', (heard, line) => {
    expect(repairSpokenLine(heard)).toBe(line);
  });

  it('returns an ordinary line untouched', () => {
    expect(repairSpokenLine('What is our status?')).toBe('What is our status?');
  });
});
