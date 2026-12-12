import { describe, expect, it } from 'vitest';
import { copilotSuggestions } from './copilotSuggestions';

const texts = (draft: string, pending = false): readonly string[] =>
  copilotSuggestions(draft, { pending }).map((suggestion) => suggestion.text);

describe('copilotSuggestions', () => {
  it('offers read-only starters for an empty draft', () => {
    expect(texts('')).toEqual(['status', 'where', 'cargo', 'what should I do next', 'help']);
    expect(texts('  ')).toEqual(texts(''));
  });

  it('offers only yes/no while a proposal is pending', () => {
    expect(texts('', true)).toEqual(['yes', 'no']);
    expect(texts('y', true)).toEqual(['yes']);
    expect(texts('yes', true)).toEqual([]);
    expect(texts('sel', true)).toEqual([]);
  });

  it('completes verb prefixes with the canonical phrases help lists', () => {
    expect(texts('sel')).toEqual(['select <system>', 'sell 3 <element>']);
    expect(texts('buy')).toEqual(['buy 3 <element>', 'buy 2 recon probes', 'buy 2 survey probes']);
    expect(texts('buy 2')).toEqual(['buy 2 recon probes', 'buy 2 survey probes']);
    expect(texts('probe')).toEqual(['probes', 'probe recon NE', 'probe survey NE']);
    expect(texts('sor')).toEqual(['sort contracts by payout']);
  });

  it('matches case-insensitively and trims the draft', () => {
    expect(texts('  SEL')).toEqual(texts('sel'));
  });

  it('marks placeholder phrases as completions and plain commands as one-tap sends', () => {
    const [completion] = copilotSuggestions('select', { pending: false });
    expect(completion).toEqual({ text: 'select <system>', completion: true });
    expect(copilotSuggestions('statu', { pending: false })).toEqual([
      { text: 'status', completion: false },
    ]);
  });

  it('hides suggestions once the draft is complete or is free text', () => {
    expect(texts('status')).toEqual([]);
    expect(texts('select kepler')).toEqual([]);
    expect(texts('xyzzy')).toEqual([]);
  });

  it('caps the strip at eight suggestions, shortest first', () => {
    const suggestions = copilotSuggestions('s', { pending: false });
    expect(suggestions.length).toBeLessThanOrEqual(8);
    const lengths = suggestions.map((suggestion) => suggestion.text.length);
    expect(lengths).toEqual([...lengths].sort((a, b) => a - b));
  });
});
