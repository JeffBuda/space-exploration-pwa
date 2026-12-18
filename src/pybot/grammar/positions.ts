import type { Span } from '../ast/nodes';

export interface Positions {
  /** Spans are 1-based for line and column; the end is exclusive. */
  readonly span: (start: number, end: number) => Span;
}

interface Point {
  readonly line: number;
  readonly col: number;
}

/** Offsets at which the lines of `source` start; line 1 starts at 0. */
function lineStartsOf(source: string): readonly number[] {
  const newlines = source
    .split('')
    .flatMap((char, index): readonly number[] => (char === '\n' ? [index + 1] : []));
  return [0, ...newlines];
}

export function createPositions(source: string): Positions {
  const lineStarts = lineStartsOf(source);
  const span = (start: number, end: number): Span => {
    const first = locate(lineStarts, start);
    const last = locate(lineStarts, end);
    return { line: first.line, col: first.col, endLine: last.line, endCol: last.col };
  };
  return { span };
}

function locate(lineStarts: readonly number[], offset: number): Point {
  const index = lastStartAtMost(lineStarts, offset, 0, lineStarts.length - 1);
  return { line: index + 1, col: offset - (lineStarts[index] ?? 0) + 1 };
}

function lastStartAtMost(
  starts: readonly number[],
  offset: number,
  low: number,
  high: number
): number {
  if (low >= high) {
    return low;
  }
  const middle = Math.ceil((low + high) / 2);
  return (starts[middle] ?? 0) <= offset
    ? lastStartAtMost(starts, offset, middle, high)
    : lastStartAtMost(starts, offset, low, middle - 1);
}
