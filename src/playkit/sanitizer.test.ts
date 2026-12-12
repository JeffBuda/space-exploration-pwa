/**
 * Speech sanitizer contract (SPK-001, SPK-002, SPK-003, GRD-035).
 */

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { INTENT_LEDGER } from './ledger';
import { PRONUNCIATION_LEXICON, SYMBOL_WORDS, speak } from './sanitizer';
import { SpokenText } from './types';

describe('speak', () => {
  it('makes a SpokenText', () => {
    expect(speak('Docked.')).toBeInstanceOf(SpokenText);
  });

  it('expands abbreviations to spoken words', () => {
    expect(speak('EN 100 CR at 10 LY').text).toBe('energy 100 credits at 10 light-years');
  });

  it('leaves mixed-case words alone, so the element Cr is not "credits"', () => {
    expect(speak('buy 3 Cr').text).toBe('buy 3 Cr');
    expect(speak('en route to Sol').text).toBe('en route to Sol');
  });

  it('speaks every lexicon entry', () => {
    for (const [abbreviation, word] of Object.entries(PRONUNCIATION_LEXICON)) {
      expect(speak(abbreviation).text).toBe(word);
    }
  });

  it('removes system ids in any case, including suffixes', () => {
    expect(speak('warp to sys-004 now').text).toBe('warp to now');
    expect(speak('go to SYS-004').text).toBe('go to');
    expect(speak('orbit sys-004-planet-2:m1 next').text).toBe('orbit next');
  });

  it('removes markdown markers but keeps the words', () => {
    expect(speak('**bold** and *italic* and `code`').text).toBe('bold and italic and code');
    expect(speak('# heading').text).toBe('heading');
  });

  it('says words for symbols', () => {
    expect(speak('a -> b => c').text).toBe('a to b to c');
    expect(speak('cost 50% + 10 & 5 = 60').text).toBe('cost 50 percent plus 10 and 5 equals 60');
    expect(speak('at least ≥ 3 ± 1').text).toBe('at least at least 3 plus or minus 1');
  });

  it('closes the gap before punctuation', () => {
    expect(speak('Docked at Sol (safe).').text).toBe('Docked at Sol safe.');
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

  it('has a spoken word for every symbol it knows', () => {
    for (const word of Object.values(SYMBOL_WORDS)) expect(word).toMatch(/^[a-z ]+$/);
  });
});

describe('speech hygiene (property test)', () => {
  const alphabet = fc.constantFrom(
    ...'abcXYZ019 -_*`#[](){}|~!>=+&%@/:.,'.split(''),
    'EN',
    'CR',
    'LY',
    'sys-004',
    'SYS-004',
    '->',
    '=>',
    '≥'
  );
  const raw = fc.array(alphabet, { maxLength: 24 }).map((parts) => parts.join(' '));

  it('never emits markdown, ids, symbols, or bare abbreviations', () => {
    fc.assert(
      fc.property(raw, (input) => {
        const spoken = speak(input).text;
        expect(spoken).not.toMatch(/[*_`#[\](){}|~!>=+&%@/≥≤±×]/);
        expect(spoken).not.toMatch(/\b[a-z]+-\d{3,}\b/i);
        expect(spoken).not.toMatch(/\b(EN|CR|LY)\b/);
        expect(spoken).not.toMatch(/^\s|\s$|\s{2}/);
      })
    );
  });

  it('is idempotent', () => {
    fc.assert(
      fc.property(raw, (input) => {
        const once = speak(input).text;
        expect(speak(once).text).toBe(once);
      })
    );
  });

  it('holds for every intent speech template', () => {
    for (const entry of Object.values(INTENT_LEDGER)) {
      if (typeof entry === 'string') continue;
      const spoken = entry.speechTemplate({ label: '**Sol** (sys-004)' }).text;
      expect(spoken).not.toMatch(/[*_`#[\](){}|~]|\b[a-z]+-\d{3,}\b/i);
    }
  });
});
