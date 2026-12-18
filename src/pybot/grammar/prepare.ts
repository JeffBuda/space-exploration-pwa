import { PYBOT_LIMITS } from '../limits';
import type { ParseError } from './errors';
import { createPositions } from './positions';
import { finishScan, scanTokens } from './scan';
import { firstTokenError } from './tokenErrors';
import { tokenize } from './tokens';

type PrepareOutcome =
  | { readonly ok: true; readonly text: string; readonly toSource: (offset: number) => number }
  | { readonly ok: false; readonly error: ParseError };

function sizeError(source: string): ParseError | undefined {
  const { maxSourceChars, maxLines } = PYBOT_LIMITS;
  if (source.length > maxSourceChars) {
    return {
      code: 'too_large',
      span: createPositions(source).span(maxSourceChars, maxSourceChars + 1),
    };
  }
  const lines = source.split('\n');
  if (lines.length > maxLines) {
    const start = lines.slice(0, maxLines).join('\n').length + 1;
    return { code: 'too_many_lines', span: createPositions(source).span(start, start + 1) };
  }
  return undefined;
}

function lineLengthError(source: string): ParseError | undefined {
  const lines = source.split('\n');
  const index = lines.findIndex((line) => line.length > PYBOT_LIMITS.maxLineChars);
  if (index < 0) {
    return undefined;
  }
  const start = lines.slice(0, index).reduce((sum, line) => sum + line.length + 1, 0);
  const length = lines.slice(index, index + 1).join('').length;
  return { code: 'line_too_long', span: createPositions(source).span(start, start + length) };
}

/** Counts the markers strictly before `value`; markers are sorted, so this is a lower-bound search. */
function markersBefore(
  sorted: readonly number[],
  value: number,
  low: number,
  high: number
): number {
  if (low >= high) {
    return low;
  }
  const middle = Math.floor((low + high) / 2);
  return sorted[middle] < value
    ? markersBefore(sorted, value, middle + 1, high)
    : markersBefore(sorted, value, low, middle);
}

function sourceOffsetOf(markers: readonly number[], offset: number): number {
  return offset - markersBefore(markers, offset, 0, markers.length);
}

/**
 * The pre-pass (SPEC section 1): limits, character rules, nesting, and the indentation layout.
 * Returns the transformed text for the grammar and a map from its offsets back to the source.
 */
export function prepareSource(source: string): PrepareOutcome {
  const sized = sizeError(source);
  if (sized !== undefined) {
    return { ok: false, error: sized };
  }
  const positions = createPositions(source);
  const tokens = tokenize(source);
  const scanned = finishScan(scanTokens(tokens, positions), source);
  const error = firstTokenError(tokens, positions) ?? scanned.error ?? lineLengthError(source);
  if (error !== undefined) {
    return { ok: false, error };
  }
  return {
    ok: true,
    text: scanned.out,
    toSource: (offset) => sourceOffsetOf(scanned.markers, offset),
  };
}
