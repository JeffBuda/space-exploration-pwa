import type { Diagnostic } from '@codemirror/lint';
import type { Text } from '@codemirror/state';
import type { IdeProblem } from '../check/problems';

/** Check reports 1-based positions; the editor wants offsets, so out-of-range positions are clamped to the text. */
export function editorDiagnostics(
  doc: Readonly<Text>,
  problems: readonly IdeProblem[]
): readonly Diagnostic[] {
  return problems.map((problem): Diagnostic => {
    const from = offsetOf(doc, problem.line, problem.col);
    const to = Math.max(from, offsetOf(doc, problem.endLine, problem.endCol));
    return { from, to, severity: 'error', message: problem.message, source: 'PyBot Check' };
  });
}

function offsetOf(doc: Readonly<Text>, line: number, col: number): number {
  const lineNumber = Math.min(Math.max(line, 1), doc.lines);
  const info = doc.line(lineNumber);
  return info.from + Math.min(Math.max(col - 1, 0), info.length);
}
