/** StarBot persona copy check (DLG-010, GRD-036): terse output, no canned assistant phrases, no emoji. */

export const BANNED_PHRASES: readonly string[] = [
  "I'd be happy to",
  'I am happy to',
  'as an AI',
  'as a language model',
  'certainly',
  'delve',
  'in conclusion',
  'it is important to note',
];

/** Pictographs and flags only. `\p{Emoji}` also matches digits, `#`, and `*`. */
export const EMOJI = /[\p{Extended_Pictographic}\p{Regional_Indicator}\u20E3]/u;

export function checkPersona(text: string): string[] {
  const lowered = text.toLowerCase();
  const findings = BANNED_PHRASES.filter((phrase) => lowered.includes(phrase.toLowerCase()));
  return EMOJI.test(text) ? [...findings, 'emoji'] : findings;
}
