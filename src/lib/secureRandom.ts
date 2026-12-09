/** A uniform draw in [0, 1) from the browser's cryptographic generator. Not for game outcomes. */
export function secureRandomUnit(): number {
  const word = new Uint32Array(1);
  crypto.getRandomValues(word);
  return word[0] / 2 ** 32;
}
