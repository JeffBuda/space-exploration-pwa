import type { Span } from '../ast/nodes';
import type { DiagnosticCode, LadderStep } from './codes';
import { ladderOf, messageOf } from './messages';
import { sortedBy } from './order';

/** One refusal: where it is, what to tell the player, and the ladder step that would add it (LANGUAGE.md section 10). */
export interface Diagnostic {
  readonly code: DiagnosticCode;
  readonly message: string;
  readonly span: Span;
  readonly ladder: LadderStep | null;
}

/** Builds a diagnostic; `subject` and `extra` fill the placeholders of the message for that code. */
export function diagnostic(code: DiagnosticCode, span: Span, subject = '', extra = ''): Diagnostic {
  return {
    code,
    message: messageOf(code, { subject, extra }),
    span,
    ladder: ladderOf(code),
  };
}

/** The sentence a player reads: the position in front of the message. */
export function describeDiagnostic(item: Diagnostic): string {
  return `Line ${item.span.line}, column ${item.span.col}: ${item.message}`;
}

/** Source order, so the first problem the player sees is the first one in the script. */
export function sortDiagnostics(items: readonly Diagnostic[]): readonly Diagnostic[] {
  return sortedBy(items, comparePositions);
}

function comparePositions(first: Diagnostic, second: Diagnostic): number {
  return first.span.line - second.span.line || first.span.col - second.span.col;
}
