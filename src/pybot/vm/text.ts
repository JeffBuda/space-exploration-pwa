/**
 * Text as Python counts it: one character per code point, not per UTF-16 unit, so `len("😀")` is 1 and `"😀"[0]` is
 * the emoji. The common all-BMP string takes the fast path.
 */
const hasSurrogatePair = (text: string): boolean => /[\ud800-\udbff][\udc00-\udfff]/.test(text);
const surrogatePairCount = (text: string): number =>
  text.match(/[\ud800-\udbff][\udc00-\udfff]/g)?.length ?? 0;

/** The characters Python's `str.isspace` accepts, which is what `strip()` and `split()` treat as whitespace. */
export const PY_SPACE_CLASS =
  '\\t\\n\\v\\f\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000';

export function textLength(text: string): number {
  return hasSurrogatePair(text) ? text.length - surrogatePairCount(text) : text.length;
}

/** Every character of the text, one array item per code point. */
export function textChars(text: string): readonly string[] {
  return hasSurrogatePair(text) ? Array.from(text) : text.split('');
}

/** The character at a code-point index already known to be in range. */
export function charAt(text: string, index: number): string {
  return hasSurrogatePair(text) ? Array.from(text)[index] : text[index];
}

/** -1, 0 or 1 by code point, which is Python's string order (JavaScript's own order is by UTF-16 unit). */
export function compareText(left: string, right: string): number {
  if (hasSurrogatePair(left) || hasSurrogatePair(right)) {
    return compareChars(Array.from(left), Array.from(right));
  }
  if (left < right) {
    return -1;
  }
  return left > right ? 1 : 0;
}

function compareChars(left: readonly string[], right: readonly string[]): number {
  const shared = Math.min(left.length, right.length);
  const at = Array.from({ length: shared }, (_, index) => index).find(
    (index) => left[index] !== right[index]
  );
  if (at === undefined) {
    return Math.sign(left.length - right.length);
  }
  return (left[at].codePointAt(0) ?? 0) < (right[at].codePointAt(0) ?? 0) ? -1 : 1;
}
