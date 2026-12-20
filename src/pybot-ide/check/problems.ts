import { checkSource } from '@/pybot/check/check';
import type { DiagnosticCode } from '@/pybot/check/codes';

/** One refusal as the IDE shows it. Positions are 1-based, as Check reports them. */
export interface IdeProblem {
  readonly code: DiagnosticCode;
  readonly message: string;
  readonly line: number;
  readonly col: number;
  readonly endLine: number;
  readonly endCol: number;
}

/** What Check says about a script; empty when the script is valid. */
export function problemsOf(source: string): readonly IdeProblem[] {
  const outcome = checkSource(source);
  if (outcome.ok) {
    return [];
  }
  return outcome.diagnostics.map((item): IdeProblem => ({
    code: item.code,
    message: item.message,
    line: item.span.line,
    col: item.span.col,
    endLine: item.span.endLine,
    endCol: item.span.endCol,
  }));
}
