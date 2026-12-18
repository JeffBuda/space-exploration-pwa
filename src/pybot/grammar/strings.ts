import { lookup } from '../../lib/records';

/** Escape letters that need digits after them; alone they are malformed (PB-040). */
const BARE_ESCAPES: readonly string[] = Object.freeze(['x', 'u', 'U', 'N']);

const SIMPLE_ESCAPES: Readonly<Record<string, string>> = Object.freeze({
  '\\': '\\',
  "'": "'",
  '"': '"',
  a: '\u0007',
  b: '\b',
  f: '\f',
  n: '\n',
  r: '\r',
  t: '\t',
  v: '\v',
});

type DecodeResult =
  | { readonly kind: 'ok'; readonly value: string }
  | { readonly kind: 'unicode_name' }
  | { readonly kind: 'bad_escape' };

/** The part of an escape match the decoder reads: the text after the backslash. */
type EscapeMatch = Readonly<Record<number, string>>;

/** A backslash and the escape after it: \N{...}, \xhh, \uhhhh, \Uhhhhhhhh, octal digits, or any one character. */
function escapeSource(): string {
  return String.raw`\\(N\{[^}]*\}|x[\dA-Fa-f]{2}|u[\dA-Fa-f]{4}|U[\dA-Fa-f]{8}|[0-7]{1,3}|[\s\S])`;
}

function codePoint(digits: string, radix: number): string | undefined {
  const value = Number.parseInt(digits, radix);
  return value <= 0x10ffff ? String.fromCodePoint(value) : undefined;
}

/** The text an escape stands for, or undefined when the escape is malformed. Unknown escapes keep their backslash. */
function decodeEscape(code: string): string | undefined {
  if (/^[xuU][\dA-Fa-f]+$/.test(code)) {
    return codePoint(code.slice(1), 16);
  }
  if (/^[0-7]+$/.test(code)) {
    return codePoint(code, 8);
  }
  if (BARE_ESCAPES.includes(code)) {
    return undefined;
  }
  return lookup(SIMPLE_ESCAPES, code) ?? `\\${code}`;
}

function escapeProblem(code: string): DecodeResult['kind'] | undefined {
  if (code.startsWith('N{')) {
    return 'unicode_name';
  }
  return decodeEscape(code) === undefined ? 'bad_escape' : undefined;
}

/** Decodes a plain string body as CPython does, naming the escapes PyBot does not decode (PB-040). */
export function decodeStrict(body: string): DecodeResult {
  const problem = Array.from(body.matchAll(new RegExp(escapeSource(), 'g')), (match: EscapeMatch) =>
    escapeProblem(match[1])
  ).find((found) => found !== undefined);
  if (problem !== undefined) {
    return problem === 'unicode_name' ? { kind: 'unicode_name' } : { kind: 'bad_escape' };
  }
  return {
    kind: 'ok',
    value: body.replace(
      new RegExp(escapeSource(), 'g'),
      (_match, code: string) => decodeEscape(code) ?? ''
    ),
  };
}
