import type { ParseError } from './errors';
import type { Positions } from './positions';
import type { Token } from './tokens';

function errorAt(
  positions: Positions,
  token: Token,
  index: number,
  error: Omit<ParseError, 'span'>
): ParseError {
  const start = token.start + index;
  return { ...error, span: positions.span(start, start + 1) };
}

/** Tab, carriage return and the other control characters; a newline is a token of its own. */
function isTabOrControl(code: number): boolean {
  // Carriage return (0x0d) is a line ending, not a control character: CRLF and lone CR are
  // accepted line endings (Python-compatible), so Check tolerates Windows line endings.
  return (
    code === 0x09 ||
    code <= 0x08 ||
    code === 0x0b ||
    code === 0x0c ||
    (code >= 0x0e && code <= 0x1f) ||
    code === 0x7f
  );
}

function isNonAscii(code: number): boolean {
  return code > 0x7f;
}

/** The index of the first UTF-16 unit of `text` whose code passes `test`, or -1. */
function firstUnit(text: string, test: (code: number) => boolean): number {
  return text.split('').findIndex((unit) => test(unit.charCodeAt(0)));
}

function characterError(token: Token, positions: Positions): ParseError | undefined {
  const control = firstUnit(token.text, isTabOrControl);
  if (control >= 0) {
    const code = token.text.charAt(control) === '\t' ? 'tab' : 'control_character';
    return errorAt(positions, token, control, { code });
  }
  const isText = token.kind === 'string' || token.kind === 'comment';
  const nonAscii = isText ? -1 : firstUnit(token.text, isNonAscii);
  return nonAscii >= 0 ? errorAt(positions, token, nonAscii, { code: 'non_ascii' }) : undefined;
}

function tokenError(token: Token, positions: Positions): ParseError | undefined {
  if (token.kind === 'unterminated') {
    return errorAt(positions, token, 0, { code: 'syntax' });
  }
  if (token.kind === 'continuation' || token.text.includes('\\\n')) {
    const index = token.text.indexOf('\\');
    return errorAt(positions, token, index, {
      code: 'unsupported',
      construct: 'backslash_continuation',
    });
  }
  return characterError(token, positions);
}

/** The first character or token the pre-pass refuses, in source order (PB-052, PB-142). */
export function firstTokenError(
  tokens: readonly Token[],
  positions: Positions
): ParseError | undefined {
  return tokens.reduce<ParseError | undefined>(
    (found, token) => found ?? tokenError(token, positions),
    undefined
  );
}
