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

/** Any unicode emoji. */
export const EMOJI = /\p{Emoji}/u;

export function checkPersona(text: string): string[] {
  const lowered = text.toLowerCase();
  let findings: string[] = [];
  for (const phrase of BANNED_PHRASES) {
    if (lowered.includes(phrase.toLowerCase())) findings = [...findings, phrase];
  }
  if (EMOJI.test(text)) findings = [...findings, 'emoji'];
  return findings;
}
