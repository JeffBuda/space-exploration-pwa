import { Text } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import type { IdeProblem } from '../check/problems';
import { editorDiagnostics } from './editorDiagnostics';

function problem(overrides: Partial<IdeProblem>): IdeProblem {
  return {
    code: 'main.missing',
    message: 'a message',
    line: 1,
    col: 1,
    endLine: 1,
    endCol: 2,
    ...overrides,
  };
}

const doc = Text.of(['def main():', '    x = 1']);

describe('editorDiagnostics (Check positions as editor squiggles)', () => {
  it('maps a 1-based line and column to the offset in the document', () => {
    const [squiggle] = editorDiagnostics(doc, [
      problem({ line: 2, col: 5, endLine: 2, endCol: 6 }),
    ]);
    expect(squiggle).toMatchObject({ from: 16, to: 17 });
  });

  it('clamps a column past the end of its line to the end of that line', () => {
    const [squiggle] = editorDiagnostics(doc, [problem({ line: 1, col: 99, endCol: 99 })]);
    expect(squiggle?.from).toBe(doc.line(1).to);
  });

  it('clamps a line past the end of the document to the last line', () => {
    const [squiggle] = editorDiagnostics(doc, [problem({ line: 9, col: 1, endLine: 9 })]);
    expect(squiggle?.from).toBe(doc.line(2).from);
  });

  it('marks every problem as an error from the PyBot Check source', () => {
    const squiggles = editorDiagnostics(doc, [problem({}), problem({ line: 2 })]);
    expect(squiggles.map((item) => item.severity)).toEqual(['error', 'error']);
    expect(squiggles.every((item) => item.source === 'PyBot Check')).toBe(true);
  });
});
