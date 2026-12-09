/**
 * Speech sanitizer contract (SPK-001, SPK-002, SPK-003).
 */

import { describe, expect, it } from 'vitest';
import { speak } from './sanitizer';

describe('speak', () => {
  it('expands abbreviations to spoken words', () => {
    expect(speak('EN 100 CR at 10 LY').text).toBe('energy 100 credits at 10 light-years');
  });

  it('expands abbreviations case-insensitively', () => {
    expect(speak('en cr ly').text).toBe('energy credits light-years');
  });

  it('removes system ids such as sys-004', () => {
    expect(speak('warp to sys-004 now').text).toBe('warp to now');
    expect(speak('node-123 is the target').text).toBe('is the target');
  });

  it('removes markdown markers but keeps the words', () => {
    expect(speak('**bold** and *italic* and `code`').text).toBe('bold and italic and code');
    expect(speak('# heading').text).toBe('heading');
  });

  it('removes symbols screen readers spell out', () => {
    expect(speak('a -> b => c').text).toBe('a b c');
  });

  it('collapses whitespace and trims', () => {
    expect(speak('  EN   CR  ').text).toBe('energy credits');
  });

  it('leaves ordinary sentences intact', () => {
    expect(speak('Docked at Sol.').text).toBe('Docked at Sol.');
  });

  it('passes through abbreviations that are not in the lexicon', () => {
    expect(speak('XX 99 ZZ').text).toBe('XX 99 ZZ');
  });
});

import fc from 'fast-check';

describe('speech hygiene (property test)', () => {
  it('never emits markdown, system ids, or bare abbreviations over generated input', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 60 }), (raw) => {
        const spoken = speak(raw).text;
        expect(spoken).not.toMatch(/\*\*|\*|_|`|#|\[|\]|\(|\)|~|\|/);
        expect(spoken).not.toMatch(/\b[a-z]+-\d{3,}\b/);
        expect(spoken).not.toMatch(/\bEN\b|\bCR\b|\bLY\b/);
        expect(spoken).not.toMatch(/->|=>/);
      })
    );
  });
});
